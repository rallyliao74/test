/**
 * 台美股「盤中即時資訊」後端引擎：
 * - 台股（上市 TWSE + 上櫃 TPEx）：串接臺灣證券交易所 MIS 即時報價 API (mis.twse.com.tw)
 *   同時支援 tse_（上市）與 otc_（上櫃），取得真實盤中成交價、撮合時間、當日開高低、漲停/跌停價、
 *   累積張數、單量、完整五檔委買/委賣價量，並搭配 Yahoo 1m 回補真實 VWAP 與分時明細。
 * - 美股（NASDAQ / NYSE）：整合 Nasdaq 即時報價與逐筆成交流 (api.nasdaq.com) 與 Yahoo Finance 1m，
 *   取得真實即時價、盤前/盤後延伸報價、Level 1 最佳買一/賣一價量與價差 (Spread)、當日 VWAP 與逐筆明細。
 * - 市場時鐘：精準計算台北（台股）與美東（美股）開盤／盤前／盤後／休市即時狀態。
 */

import { getFullTwSearchDirectory, isTpexOtcCode } from './taxonomy.js';

const MIS_BATCH_TTL_MS = 2500;
const US_INTRADAY_TTL_MS = 3000;
const TW_BACKFILL_TTL_MS = 20 * 1000;

const misCache = new Map(); // code -> { data, expiresAt }
const misLastValidPrice = new Map(); // code -> number
const twBoardCache = new Map(); // code -> 'tse' | 'otc'
const twTickHistory = new Map(); // code -> [{ time, price, volume, unitZh, cumLots, side, sessionZh }]
const twBackfillCache = new Map(); // code -> { vwap, ticks, expiresAt }
const usIntradayCache = new Map(); // yahooSymbol -> { data, expiresAt }

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function numOrNull(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const cleaned = String(v).replace(/[$,%\s,]/g, '');
  if (!cleaned || cleaned === 'N/A' || cleaned === '--') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function round(v, digits = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function getZonedClockParts(timeZone) {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const isWeekend = parts.weekday === 'Sat' || parts.weekday === 'Sun';
  return {
    weekday: parts.weekday,
    isWeekend,
    dateStr: `${parts.year}${parts.month}${parts.day}`,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    hmStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutesOfDay: hour * 60 + minute,
  };
}

/**
 * 精準計算台股（台北時間）與美股（美東時間）盤中／盤前／盤後／休市狀態
 */
export function getMarketSessions() {
  const twClock = getZonedClockParts('Asia/Taipei');
  const usClock = getZonedClockParts('America/New_York');

  let twState = 'CLOSED';
  let twLabelZh = '台股休市';
  if (!twClock.isWeekend) {
    if (twClock.minutesOfDay >= 510 && twClock.minutesOfDay < 540) {
      twState = 'PRE_MARKET';
      twLabelZh = '台股盤前試撮';
    } else if (twClock.minutesOfDay >= 540 && twClock.minutesOfDay <= 810) {
      twState = 'OPEN';
      twLabelZh = '台股盤中即時';
    } else if (twClock.minutesOfDay > 810 && twClock.minutesOfDay <= 870) {
      twState = 'POST_MARKET';
      twLabelZh = '台股盤後定價';
    }
  }

  let usState = 'CLOSED';
  let usLabelZh = '美股休市';
  if (!usClock.isWeekend) {
    if (usClock.minutesOfDay >= 240 && usClock.minutesOfDay < 570) {
      usState = 'PRE_MARKET';
      usLabelZh = '美股盤前交易';
    } else if (usClock.minutesOfDay >= 570 && usClock.minutesOfDay < 960) {
      usState = 'OPEN';
      usLabelZh = '美股盤中即時';
    } else if (usClock.minutesOfDay >= 960 && usClock.minutesOfDay < 1200) {
      usState = 'POST_MARKET';
      usLabelZh = '美股盤後交易';
    }
  }

  return {
    updatedAt: new Date().toISOString(),
    tw: {
      market: 'TW',
      state: twState,
      isLive: twState === 'OPEN' || twState === 'PRE_MARKET',
      labelZh: twLabelZh,
      localTime: twClock.hmStr,
      localDate: twClock.dateStr,
      tzLabelZh: '台北',
    },
    us: {
      market: 'US',
      state: usState,
      isLive: usState === 'OPEN' || usState === 'PRE_MARKET' || usState === 'POST_MARKET',
      labelZh: usLabelZh,
      localTime: usClock.hmStr,
      localDate: usClock.dateStr,
      tzLabelZh: '美東',
    },
  };
}

function parseFiveLevels(priceStr, volStr) {
  const prices = String(priceStr || '')
    .split('_')
    .map((s) => numOrNull(s))
    .filter((v) => v !== null && v > 0);
  const vols = String(volStr || '')
    .split('_')
    .map((s) => numOrNull(s))
    .filter((v) => v !== null && v >= 0);

  const levels = [];
  const len = Math.min(5, prices.length);
  for (let i = 0; i < len; i++) {
    levels.push({
      price: round(prices[i], 2),
      volumeLots: Math.round(vols[i] ?? 0),
    });
  }
  return levels;
}

/**
 * 修正後之台股即時撮合逐筆紀錄：
 * 以「時間 + 價格 + 累計張數」嚴格去重，避免休市或輪詢重複洗版
 */
function recordTwTick(code, item) {
  if (!item.tradeTime || !item.price) return [];
  let list = twTickHistory.get(code);
  if (!list) {
    if (twTickHistory.size > 250) {
      const oldest = twTickHistory.keys().next().value;
      if (oldest) twTickHistory.delete(oldest);
    }
    list = [];
    twTickHistory.set(code, list);
  }

  const bestBid = item.orderBook.bids[0]?.price ?? null;
  const bestAsk = item.orderBook.asks[0]?.price ?? null;
  let side = 'neutral';
  if (bestAsk && item.price >= bestAsk) side = 'buy';
  else if (bestBid && item.price <= bestBid) side = 'sell';

  const top = list[0];
  const isDuplicate =
    top &&
    top.time === item.tradeTime &&
    top.price === item.price &&
    top.cumLots === item.totalLots;

  if (!isDuplicate) {
    let deltaLots = 0;
    if (top && item.totalLots > (top.cumLots || 0)) {
      deltaLots = item.totalLots - (top.cumLots || 0);
    } else if (item.lastTradeLots && item.lastTradeLots > 0) {
      deltaLots = item.lastTradeLots;
    }

    list.unshift({
      time: item.tradeTime,
      price: item.price,
      volume: deltaLots,
      unitZh: '張',
      cumLots: item.totalLots,
      side,
      sessionZh: '即時',
    });
    if (list.length > 30) list.length = 30;
  }

  return list.slice(0, 25).map(({ cumLots: _c, ...rest }) => rest);
}

function parseMisItem(m, boardHint) {
  const code = String(m.c || '').trim();
  if (!code) return null;

  const prevClose = numOrNull(m.y);
  const zPrice = numOrNull(m.z);
  const open = numOrNull(m.o);
  const high = numOrNull(m.h);
  const low = numOrNull(m.l);
  const limitUp = numOrNull(m.u);
  const limitDown = numOrNull(m.w);
  const totalLots = Math.round(numOrNull(m.v) ?? 0);
  const lastTradeLots = Math.round(numOrNull(m.tv) ?? 0);
  const bids = parseFiveLevels(m.b, m.g);
  const asks = parseFiveLevels(m.a, m.f);

  let price = zPrice;
  let priceBasis = 'last';
  if (price && price > 0) {
    misLastValidPrice.set(code, price);
  } else if (misLastValidPrice.has(code)) {
    price = misLastValidPrice.get(code);
    priceBasis = 'cached_last';
  } else if (bids[0]?.price && asks[0]?.price) {
    price = round((bids[0].price + asks[0].price) / 2, 2);
    priceBasis = 'orderbook';
  } else if (bids[0]?.price || asks[0]?.price) {
    price = bids[0]?.price ?? asks[0]?.price;
    priceBasis = 'orderbook';
  } else {
    price = open ?? prevClose;
    priceBasis = 'open';
  }

  if (!price || price <= 0) return null;

  const exRaw = String(m.ex || boardHint || 'tse').toLowerCase();
  const board = exRaw === 'otc' ? 'otc' : 'tse';
  twBoardCache.set(code, board);

  const refPrev = prevClose && prevClose > 0 ? prevClose : price;
  const change = round(price - refPrev, 2) ?? 0;
  const changePercent = refPrev > 0 ? round((change / refPrev) * 100, 2) ?? 0 : 0;

  const totalBidLots = bids.reduce((acc, lv) => acc + lv.volumeLots, 0);
  const totalAskLots = asks.reduce((acc, lv) => acc + lv.volumeLots, 0);
  const bidAskTotal = totalBidLots + totalAskLots;
  const bidRatioPct = bidAskTotal > 0 ? round((totalBidLots / bidAskTotal) * 100, 1) : 50;

  const vwapEstimate = high && low ? round((high + low + price * 2) / 4, 2) : price;

  let limitStatus = 'normal';
  if (limitUp && price >= limitUp * 0.995) limitStatus = 'near_limit_up';
  else if (limitDown && price <= limitDown * 1.005) limitStatus = 'near_limit_down';

  const parsed = {
    symbol: `TW:${code}`,
    code,
    board,
    sourceZh: board === 'otc' ? '櫃買中心 MIS 五檔' : '證交所 MIS 五檔',
    nameZh: String(m.n || code).trim(),
    market: 'TW',
    price: round(price, 2),
    priceBasis,
    prevClose: round(refPrev, 2),
    change,
    changePercent,
    open: round(open ?? price, 2),
    high: round(high ?? price, 2),
    low: round(low ?? price, 2),
    limitUp: round(limitUp, 2),
    limitDown: round(limitDown, 2),
    limitStatus,
    totalLots,
    volumeShares: totalLots * 1000,
    lastTradeLots,
    vwap: vwapEstimate,
    tradeTime: String(m.t || '').trim(),
    tradeDate: String(m.d || '').trim(),
    orderBook: {
      bids,
      asks,
      totalBidLots,
      totalAskLots,
      bidRatioPct,
    },
    updatedAt: new Date().toISOString(),
  };

  parsed.recentTicks = recordTwTick(code, parsed);
  return parsed;
}

async function queryMisBatch(pairs) {
  if (pairs.length === 0) return [];
  const exCh = pairs.map(({ board, code }) => `${board}_${code}.tw`).join('|');
  const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${exCh}&json=1&delay=0`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        Referer: 'https://mis.twse.com.tw/stock/fibest.jsp',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const rawText = (await res.text()).trim();
    if (!rawText) return [];
    const json = JSON.parse(rawText);
    return Array.isArray(json?.msgArray) ? json.msgArray : [];
  } catch (err) {
    console.warn('TWSE MIS batch fetch failed:', err.message);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 批次向臺灣證券交易所／櫃買中心 MIS 取得即時盤中報價與五檔掛單簿
 * 自動區分上市 (tse_) 與上櫃 (otc_)；單檔查詢可開啟 allowOtcFallback 自動雙向探測
 */
export async function fetchTwseMisQuotes(rawCodes, options = {}) {
  const { allowOtcFallback = false } = options;
  const codes = [...new Set(rawCodes.map((c) => String(c || '').replace(/^TW:/, '').trim()))].filter(
    (c) => /^\d{4,6}[A-Z]?$/i.test(c)
  );
  const resultMap = new Map();
  if (codes.length === 0) return resultMap;

  const now = Date.now();
  const toFetch = [];
  for (const code of codes) {
    const cached = misCache.get(code);
    if (cached && now < cached.expiresAt) {
      resultMap.set(code, cached.data);
    } else {
      toFetch.push(code);
    }
  }

  if (toFetch.length === 0) return resultMap;

  const chunks = [];
  for (let i = 0; i < toFetch.length; i += 55) {
    chunks.push(toFetch.slice(i, i + 55));
  }

  const missingAfterFirstPass = [];

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    if (cIdx > 0) {
      await new Promise((r) => setTimeout(r, 1100));
    }
    const chunk = chunks[cIdx];
    const pairs = chunk.map((code) => ({
      code,
      board: twBoardCache.get(code) || (isTpexOtcCode(code) ? 'otc' : 'tse'),
    }));

    const arr = await queryMisBatch(pairs);
    const hitSet = new Set();
    for (const m of arr) {
      const code = String(m.c || '').trim();
      const boardHint = pairs.find((p) => p.code === code)?.board || 'tse';
      const parsed = parseMisItem(m, boardHint);
      if (parsed) {
        hitSet.add(parsed.code);
        misCache.set(parsed.code, { data: parsed, expiresAt: Date.now() + MIS_BATCH_TTL_MS });
        resultMap.set(parsed.code, parsed);
      }
    }

    if (allowOtcFallback) {
      for (const p of pairs) {
        if (!hitSet.has(p.code)) {
          missingAfterFirstPass.push({
            code: p.code,
            board: p.board === 'otc' ? 'tse' : 'otc',
          });
        }
      }
    }
  }

  // 若單檔在預判市場未命中（例如尚未載入名錄的上櫃股），自動改查另一市場 (otc_ <-> tse_)
  if (allowOtcFallback && missingAfterFirstPass.length > 0) {
    const retryArr = await queryMisBatch(missingAfterFirstPass);
    for (const m of retryArr) {
      const code = String(m.c || '').trim();
      const boardHint = missingAfterFirstPass.find((p) => p.code === code)?.board || 'otc';
      const parsed = parseMisItem(m, boardHint);
      if (parsed) {
        misCache.set(parsed.code, { data: parsed, expiresAt: Date.now() + MIS_BATCH_TTL_MS });
        resultMap.set(parsed.code, parsed);
      }
    }
  }

  return resultMap;
}

/**
 * 透過 Yahoo 1m 回補台股當日真實 VWAP 與最近 25 筆分時成交明細（供開窗即看完整走勢）
 */
async function fetchTwIntradayBackfill(code, board) {
  const cached = twBackfillCache.get(code);
  if (cached && Date.now() < cached.expiresAt) return cached;

  const yahooSym = `${code}.${board === 'otc' ? 'TWO' : 'TW'}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSym
  )}?range=1d&interval=1m`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;

    const timestamps = result.timestamp || [];
    const q = result.indicators?.quote?.[0] || {};
    const prevClose = numOrNull(result.meta?.previousClose ?? result.meta?.chartPreviousClose) ?? 0;

    const twFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    let vwapNum = 0;
    let vwapDen = 0;
    let prevPrice = prevClose;
    const bars = [];

    for (let i = 0; i < timestamps.length; i++) {
      const c = numOrNull(q.close?.[i]);
      if (c === null || c <= 0) continue;
      const h = numOrNull(q.high?.[i]) ?? c;
      const l = numOrNull(q.low?.[i]) ?? c;
      const volShares = Math.round(numOrNull(q.volume?.[i]) ?? 0);
      if (volShares > 0) {
        vwapNum += ((h + l + c) / 3) * volShares;
        vwapDen += volShares;
      }
      const side = c > prevPrice ? 'buy' : c < prevPrice ? 'sell' : 'neutral';
      prevPrice = c;

      const lots = Math.round(volShares / 1000);
      if (lots > 0 || i === timestamps.length - 1) {
        bars.push({
          time: `${twFmt.format(new Date(timestamps[i] * 1000))}:00`,
          price: round(c, 2),
          volume: lots,
          unitZh: '張',
          side,
          sessionZh: '分時',
        });
      }
    }

    const out = {
      vwap: vwapDen > 0 ? round(vwapNum / vwapDen, 2) : null,
      ticks: bars.slice(-25).reverse(),
      expiresAt: Date.now() + TW_BACKFILL_TTL_MS,
    };
    twBackfillCache.set(code, out);
    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 抓取 Nasdaq 即時 Level 1 報價（買一／賣一價量、即時成交價）與盤中逐筆成交明細 (realtime-trades)
 */
async function fetchNasdaqLiveFeed(usTicker) {
  const cleanTicker = String(usTicker || '').replace(/^US:/, '').trim().toUpperCase();
  if (!/^[A-Z0-9.-]{1,10}$/.test(cleanTicker)) return null;

  const headers = {
    'User-Agent': BROWSER_UA,
    Accept: 'application/json, text/plain, */*',
    Origin: 'https://www.nasdaq.com',
    Referer: 'https://www.nasdaq.com/',
  };

  const fetchWithTimeout = async (url, ms = 4200) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const [infoJson, tradesJson] = await Promise.all([
    fetchWithTimeout(`https://api.nasdaq.com/api/quote/${encodeURIComponent(cleanTicker)}/info?assetclass=stocks`),
    fetchWithTimeout(`https://api.nasdaq.com/api/quote/${encodeURIComponent(cleanTicker)}/realtime-trades?&limit=25`),
  ]);

  const primary = infoJson?.data?.primaryData || null;
  const secondary = infoJson?.data?.secondaryData || null;
  const marketStatus = String(infoJson?.data?.marketStatus || '');

  const bidPrice = numOrNull(primary?.bidPrice);
  const askPrice = numOrNull(primary?.askPrice);
  const bidSize = Math.round(numOrNull(primary?.bidSize) ?? 0);
  const askSize = Math.round(numOrNull(primary?.askSize) ?? 0);
  const lastPrice = numOrNull(primary?.lastSalePrice);
  const netChange = numOrNull(primary?.netChange);
  const pctChange = numOrNull(primary?.percentageChange);
  const isRealTime = Boolean(primary?.isRealTime);
  const lastTradeTimestamp = String(primary?.lastTradeTimestamp || '');

  let level1Quote = null;
  if ((bidPrice && bidPrice > 0) || (askPrice && askPrice > 0)) {
    const spread = bidPrice && askPrice ? round(askPrice - bidPrice, 4) : null;
    const mid = bidPrice && askPrice ? (bidPrice + askPrice) / 2 : bidPrice || askPrice;
    const spreadPct = spread !== null && mid > 0 ? round((spread / mid) * 100, 3) : null;
    const totalL1 = bidSize + askSize;
    const bidRatioPct = totalL1 > 0 ? round((bidSize / totalL1) * 100, 1) : 50;
    level1Quote = {
      bidPrice: round(bidPrice, 2),
      bidSize,
      askPrice: round(askPrice, 2),
      askSize,
      spread,
      spreadPct,
      bidRatioPct,
      isRealTime,
      timestampZh: lastTradeTimestamp,
      sourceZh: 'Nasdaq 即時買賣一檔 (Level 1)',
    };
  }

  // 解析 Nasdaq 盤中真實逐筆明細（時間精確至秒）
  const rawRows = Array.isArray(tradesJson?.data?.rows) ? tradesJson.data.rows : [];
  const liveTrades = [];
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const p = numOrNull(row.nlsPrice);
    const v = Math.round(numOrNull(row.nlsShareVolume) ?? 0);
    const t = String(row.nlsTime || '').trim();
    if (!p || !t) continue;
    const nextRow = rawRows[i + 1];
    const prevP = nextRow ? numOrNull(nextRow.nlsPrice) : null;
    let side = 'neutral';
    if (askPrice && p >= askPrice) side = 'buy';
    else if (bidPrice && p <= bidPrice) side = 'sell';
    else if (prevP !== null) side = p > prevP ? 'buy' : p < prevP ? 'sell' : 'neutral';

    liveTrades.push({
      time: t,
      price: round(p, 2),
      volume: v,
      unitZh: '股',
      side,
      sessionZh: '逐筆',
    });
  }

  return {
    marketStatus,
    isRealTime,
    lastPrice: round(lastPrice, 2),
    netChange: round(netChange, 2),
    pctChange: round(pctChange, 2),
    secondaryPrice: round(numOrNull(secondary?.lastSalePrice), 2),
    secondaryChange: round(numOrNull(secondary?.netChange), 2),
    secondaryPct: round(numOrNull(secondary?.percentageChange), 2),
    lastTradeTimestamp,
    level1Quote,
    liveTrades: liveTrades.slice(0, 25),
  };
}

/**
 * 取得美股即時盤中資訊：
 * Nasdaq Level 1 買一/賣一 + 即時逐筆成交 + 盤前/盤後延伸報價 + Yahoo VWAP 均價與內外盤動能
 */
export async function fetchUsIntradaySnapshot(canonicalSymbol, yahooSymbol) {
  const cached = usIntradayCache.get(yahooSymbol);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?range=1d&interval=1m&includePrePost=true`;

  const fetchYahoo = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(yahooUrl, {
        headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const [yahooJson, nasdaq] = await Promise.all([
      fetchYahoo(),
      fetchNasdaqLiveFeed(yahooSymbol),
    ]);

    const result = yahooJson?.chart?.result?.[0];
    if (!result?.meta && !nasdaq?.lastPrice) {
      throw new Error('Empty US intraday sources');
    }

    const meta = result?.meta || {};
    const timestamps = result?.timestamp || [];
    const q = result?.indicators?.quote?.[0] || {};
    const prevClose = round(
      meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice ?? nasdaq?.lastPrice ?? 0,
      2
    );

    const etTimeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    let vwapNum = 0;
    let vwapDen = 0;
    let buyVol = 0;
    let sellVol = 0;
    const allYahooTicks = [];
    let lastValid = null;
    let prevBarClose = prevClose;

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const c = numOrNull(q.close?.[i]);
      if (c === null || c <= 0) continue;
      const h = numOrNull(q.high?.[i]) ?? c;
      const l = numOrNull(q.low?.[i]) ?? c;
      const v = Math.round(numOrNull(q.volume?.[i]) ?? 0);
      const closeVal = round(c, 2);

      // 依美東實際鐘點精準判別盤前 / 盤中 / 盤後，避免 19:59 誤判為盤中
      const hm = etTimeFmt.format(new Date(ts * 1000));
      const [hh, mm] = hm.split(':').map(Number);
      const mins = hh * 60 + mm;
      const inPre = mins >= 240 && mins < 570;
      const inRegular = mins >= 570 && mins < 960;
      const inPost = mins >= 960 && mins <= 1200;

      if (inRegular && v > 0) {
        vwapNum += ((h + l + c) / 3) * v;
        vwapDen += v;
      }

      const side = closeVal > prevBarClose ? 'buy' : closeVal < prevBarClose ? 'sell' : 'neutral';
      if (v > 0) {
        if (side === 'buy') buyVol += v;
        else if (side === 'sell') sellVol += v;
        else {
          buyVol += v * 0.5;
          sellVol += v * 0.5;
        }
      }
      prevBarClose = closeVal;

      const sessionZh = inPre ? '盤前' : inPost ? '盤後' : '盤中';
      const barObj = {
        time: hm,
        price: closeVal,
        volume: v,
        unitZh: '股',
        side,
        sessionZh,
        inPre,
        inPost,
        inRegular,
      };
      allYahooTicks.push(barObj);
      lastValid = barObj;
    }

    const sessions = getMarketSessions();
    const isUsOpen = sessions.us.state === 'OPEN';
    const isUsPre = sessions.us.state === 'PRE_MARKET';
    const isUsPost = sessions.us.state === 'POST_MARKET';

    // 決定主報價（盤中優先採用 Nasdaq 即時成交價）
    let regularPrice = round(meta.regularMarketPrice ?? prevClose, 2);
    if (isUsOpen && nasdaq?.isRealTime && nasdaq.lastPrice) {
      regularPrice = nasdaq.lastPrice;
    } else if (!regularPrice && nasdaq?.lastPrice) {
      regularPrice = nasdaq.lastPrice;
    }
    const regularChange = round(regularPrice - prevClose, 2) ?? 0;
    const regularChangePercent =
      prevClose > 0 ? round((regularChange / prevClose) * 100, 2) ?? 0 : 0;

    // 決定盤前／盤後即時延伸報價（優先 Nasdaq 即時，再退回 Yahoo 1m 末根）
    let extendedSession = null;
    let extendedPrice = null;
    let extendedChange = null;
    let extendedChangePercent = null;
    let extendedTime = null;

    if ((isUsPre || isUsPost) && nasdaq?.isRealTime && nasdaq.lastPrice) {
      extendedSession = isUsPre ? 'PRE_MARKET' : 'POST_MARKET';
      extendedPrice = nasdaq.lastPrice;
      const baseRef = isUsPost ? regularPrice : prevClose;
      extendedChange = nasdaq.netChange ?? round(extendedPrice - baseRef, 2);
      extendedChangePercent =
        nasdaq.pctChange ?? (baseRef > 0 ? round((extendedChange / baseRef) * 100, 2) : 0);
      const timeMatch = nasdaq.lastTradeTimestamp.match(/(\d{1,2}:\d{2}\s*[AP]M)/i);
      extendedTime = timeMatch ? timeMatch[1] : sessions.us.localTime;
    } else if (lastValid && (lastValid.inPre || lastValid.inPost)) {
      extendedSession = lastValid.inPre ? 'PRE_MARKET' : 'POST_MARKET';
      extendedPrice = lastValid.price;
      const baseRef = lastValid.inPost ? regularPrice : prevClose;
      extendedChange = round(extendedPrice - baseRef, 2);
      extendedChangePercent = baseRef > 0 ? round((extendedChange / baseRef) * 100, 2) : 0;
      extendedTime = lastValid.time;
    }

    const vwap = vwapDen > 0 ? round(vwapNum / vwapDen, 2) : regularPrice;
    const totalSideVol = buyVol + sellVol;
    const buyPressurePct = totalSideVol > 0 ? round((buyVol / totalSideVol) * 100, 1) : 50;

    // 過濾 0 股雜訊：優先採用 Nasdaq 真實逐筆明細，其次取有成交量的 Yahoo 1m 明細
    let recentTicks = [];
    let ticksSourceZh = 'Yahoo 1分K明細';
    if (nasdaq?.liveTrades && nasdaq.liveTrades.length > 0) {
      recentTicks = nasdaq.liveTrades;
      ticksSourceZh = 'Nasdaq 即時逐筆';
    } else {
      const nonZero = allYahooTicks.filter((t) => t.volume > 0);
      const picked = nonZero.length >= 5 ? nonZero : allYahooTicks;
      recentTicks = picked
        .slice(-25)
        .reverse()
        .map(({ inPre: _a, inPost: _b, inRegular: _c, ...rest }) => rest);
    }

    const data = {
      symbol: canonicalSymbol,
      market: 'US',
      sourceZh: nasdaq?.level1Quote ? 'Nasdaq 即時 ＋ Yahoo 均價' : 'Yahoo 1分K 即時',
      ticksSourceZh,
      sessionState: sessions.us.state,
      sessionLabelZh: sessions.us.labelZh,
      localTime: extendedTime || lastValid?.time || sessions.us.localTime,
      tzLabelZh: '美東',
      price: regularPrice,
      prevClose,
      change: regularChange,
      changePercent: regularChangePercent,
      open: round(meta.regularMarketOpen ?? allYahooTicks[0]?.price ?? regularPrice, 2),
      high: round(meta.regularMarketDayHigh ?? regularPrice, 2),
      low: round(meta.regularMarketDayLow ?? regularPrice, 2),
      volumeShares: Math.round(meta.regularMarketVolume ?? 0),
      vwap,
      buyPressurePct,
      extendedSession,
      extendedLabelZh:
        extendedSession === 'PRE_MARKET'
          ? '盤前即時'
          : extendedSession === 'POST_MARKET'
            ? '盤後即時'
            : null,
      extendedPrice,
      extendedChange,
      extendedChangePercent,
      extendedTime,
      level1Quote: nasdaq?.level1Quote || null,
      orderBook: null,
      recentTicks,
      updatedAt: new Date().toISOString(),
    };

    usIntradayCache.set(yahooSymbol, { data, expiresAt: Date.now() + US_INTRADAY_TTL_MS });
    return data;
  } catch (err) {
    console.warn(`US intraday snapshot failed for ${yahooSymbol}:`, err.message);
    return null;
  }
}

/**
 * 針對任意單一標的（TW 上市/上櫃 或 US）取得完整「盤中即時資訊」結構
 */
export async function getSymbolIntradayInfo(canonicalSymbol, yahooSymbol, market) {
  const sessions = getMarketSessions();
  if (market === 'TW') {
    const code = canonicalSymbol.replace(/^TW:/, '');
    if (!/^\d{4,6}[A-Z]?$/i.test(code)) {
      return {
        symbol: canonicalSymbol,
        market: 'TW',
        sessionState: sessions.tw.state,
        sessionLabelZh: sessions.tw.labelZh,
        localTime: sessions.tw.localTime,
        tzLabelZh: '台北',
        orderBook: null,
        level1Quote: null,
        recentTicks: [],
        updatedAt: new Date().toISOString(),
      };
    }

    // 確保上櫃代碼表已載入（若快取已有會直接秒回）
    await getFullTwSearchDirectory().catch(() => null);

    const map = await fetchTwseMisQuotes([code], { allowOtcFallback: true });
    const mis = map.get(code);
    if (!mis) return null;

    // 同步以 Yahoo 1m 回補真實 VWAP 與近期分時明細，合併在即時撮合紀錄下方
    const backfill = await fetchTwIntradayBackfill(code, mis.board);
    const liveTicks = mis.recentTicks || [];
    let mergedTicks = [...liveTicks];
    if (backfill?.ticks?.length) {
      const seenHm = new Set(liveTicks.map((t) => String(t.time).slice(0, 5)));
      for (const bt of backfill.ticks) {
        if (!seenHm.has(String(bt.time).slice(0, 5))) {
          mergedTicks.push(bt);
        }
        if (mergedTicks.length >= 25) break;
      }
    }

    return {
      symbol: canonicalSymbol,
      market: 'TW',
      board: mis.board,
      sourceZh: mis.sourceZh,
      ticksSourceZh:
        liveTicks.length > 1
          ? `${mis.board === 'otc' ? '櫃買' : '證交所'}即時撮合 ＋ 分時明細`
          : `${mis.board === 'otc' ? '櫃買' : '證交所'}盤中撮合`,
      sessionState: sessions.tw.state,
      sessionLabelZh: sessions.tw.labelZh,
      localTime: mis.tradeTime || sessions.tw.localTime,
      tzLabelZh: '台北',
      price: mis.price,
      priceBasis: mis.priceBasis,
      prevClose: mis.prevClose,
      change: mis.change,
      changePercent: mis.changePercent,
      open: mis.open,
      high: mis.high,
      low: mis.low,
      limitUp: mis.limitUp,
      limitDown: mis.limitDown,
      limitStatus: mis.limitStatus,
      totalLots: mis.totalLots,
      lastTradeLots: mis.lastTradeLots,
      volumeShares: mis.volumeShares,
      vwap: backfill?.vwap ?? mis.vwap,
      buyPressurePct: mis.orderBook?.bidRatioPct ?? 50,
      orderBook: mis.orderBook,
      level1Quote: null,
      recentTicks: mergedTicks,
      updatedAt: mis.updatedAt,
    };
  }

  if (market === 'US' && yahooSymbol) {
    return await fetchUsIntradaySnapshot(canonicalSymbol, yahooSymbol);
  }

  return null;
}

// 盤中即時異動雷達預設監控之台股核心權值與熱門高週轉龍頭（一次 1 批 MIS 秒回）
const PULSE_TW_CODES = [
  '2330', '2317', '2454', '2308', '2382', '3231', '3711', '2303', '2357', '3008',
  '2379', '3034', '2327', '2059', '3017', '2376', '6669', '2345', '3661', '2301',
  '2881', '2882', '2891', '2886', '2884', '2603', '2609', '2615', '2618', '2412',
  '1503', '1519', '1513', '1216', '2002', '0050', '0056', '00878', '00919', '6446',
];

let pulseCache = { value: null, expiresAt: 0 };

/**
 * 頂部「台美股開休市燈號 ＋ 盤中即時異動雷達」API 資料
 */
export async function getIntradayPulse() {
  if (pulseCache.value && Date.now() < pulseCache.expiresAt) {
    return pulseCache.value;
  }

  const sessions = getMarketSessions();
  const misMap = await fetchTwseMisQuotes(PULSE_TW_CODES);
  const misList = [...misMap.values()];

  const sortedAbs = [...misList].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));
  const sortedVol = [...misList].sort((a, b) => (b.totalLots || 0) - (a.totalLots || 0));

  const alerts = [];
  const seen = new Set();

  for (const item of sortedAbs.slice(0, 8)) {
    if (seen.has(item.symbol)) continue;
    seen.add(item.symbol);
    let badgeZh = item.changePercent >= 2 ? '盤中急拉' : item.changePercent <= -2 ? '盤中急殺' : '盤中焦點';
    if (item.limitStatus === 'near_limit_up') badgeZh = '逼近漲停';
    else if (item.limitStatus === 'near_limit_down') badgeZh = '逼近跌停';
    else if ((item.orderBook?.bidRatioPct ?? 50) >= 68) badgeZh = '五檔買盤強';
    else if ((item.orderBook?.bidRatioPct ?? 50) <= 32) badgeZh = '五檔賣壓重';

    alerts.push({
      symbol: item.symbol,
      code: item.code,
      market: 'TW',
      nameZh: item.nameZh,
      price: item.price,
      changePercent: item.changePercent,
      totalLots: item.totalLots,
      tradeTime: item.tradeTime,
      bidRatioPct: item.orderBook?.bidRatioPct ?? 50,
      badgeZh,
    });
  }

  for (const item of sortedVol.slice(0, 4)) {
    if (seen.has(item.symbol)) continue;
    seen.add(item.symbol);
    alerts.push({
      symbol: item.symbol,
      code: item.code,
      market: 'TW',
      nameZh: item.nameZh,
      price: item.price,
      changePercent: item.changePercent,
      totalLots: item.totalLots,
      tradeTime: item.tradeTime,
      bidRatioPct: item.orderBook?.bidRatioPct ?? 50,
      badgeZh: '盤中熱量',
    });
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    sessions,
    twLiveCount: misList.length,
    alerts: alerts.slice(0, 12),
  };

  pulseCache = { value: payload, expiresAt: Date.now() + 8 * 1000 };
  return payload;
}
