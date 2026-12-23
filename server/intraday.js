/**
 * 台美股「盤中即時資訊」後端引擎：
 * - 台股：串接臺灣證券交易所 MIS 即時報價 API (mis.twse.com.tw)
 *   取得真實盤中成交價、撮合時間、當日開高低、漲停/跌停價、累積張數、單量、完整五檔委買/委賣價量與即時逐筆紀錄。
 * - 美股：串接 Yahoo Finance 1m (includePrePost=true) 即時分時，解析盤前/盤中/盤後延伸報價、
 *   當日均價 (VWAP)、內外盤量能比與即時分時成交明細。
 * - 市場時鐘：精準計算台北（台股）與美東（美股）開盤／盤前／盤後／休市即時狀態。
 */

const MIS_BATCH_TTL_MS = 5 * 1000;
const US_INTRADAY_TTL_MS = 8 * 1000;

const misCache = new Map(); // code -> { data, expiresAt }
const misLastValidPrice = new Map(); // code -> number
const twTickHistory = new Map(); // code -> [{ time, price, lots, side }]
const usIntradayCache = new Map(); // yahooSymbol -> { data, expiresAt }

function numOrNull(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(String(v).replace(/,/g, ''));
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

function recordTwTick(code, item) {
  if (!item.tradeTime || !item.price) return [];
  let list = twTickHistory.get(code);
  if (!list) {
    if (twTickHistory.size > 200) {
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
  if (
    !top ||
    top.time !== item.tradeTime ||
    top.price !== item.price ||
    (item.lastTradeLots && top.lots !== item.lastTradeLots)
  ) {
    const deltaLots =
      item.lastTradeLots && item.lastTradeLots > 0
        ? item.lastTradeLots
        : top && item.totalLots > (top.cumLots || 0)
          ? item.totalLots - (top.cumLots || 0)
          : 0;
    list.unshift({
      time: item.tradeTime,
      price: item.price,
      volume: deltaLots,
      unitZh: '張',
      cumLots: item.totalLots,
      side,
      sessionZh: '盤中',
    });
    if (list.length > 20) list.length = 20;
  }

  return list.slice(0, 15).map(({ cumLots: _c, ...rest }) => rest);
}

/**
 * 批次向臺灣證券交易所 MIS 取得即時盤中報價與五檔掛單簿
 * 支援一次多檔查詢（自動每 40 檔切批並行）
 */
export async function fetchTwseMisQuotes(rawCodes) {
  const codes = [...new Set(rawCodes.map((c) => String(c || '').replace(/^TW:/, '').trim()))].filter(
    (c) => /^\d{4,6}$/.test(c)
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

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    if (cIdx > 0) {
      await new Promise((r) => setTimeout(r, 1200));
    }
    const chunk = chunks[cIdx];
    const exCh = chunk.map((c) => `tse_${c}.tw`).join('|');
    const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${exCh}&json=1&delay=0`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
          Referer: 'https://mis.twse.com.tw/stock/fibest.jsp',
        },
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const rawText = (await res.text()).trim();
      const json = JSON.parse(rawText);
      const arr = Array.isArray(json?.msgArray) ? json.msgArray : [];
      for (const m of arr) {
        const code = String(m.c || '').trim();
        if (!code) continue;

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

        if (!price || price <= 0) continue;

        const refPrev = prevClose && prevClose > 0 ? prevClose : price;
        const change = round(price - refPrev, 2) ?? 0;
        const changePercent = refPrev > 0 ? round((change / refPrev) * 100, 2) ?? 0 : 0;

        const totalBidLots = bids.reduce((acc, lv) => acc + lv.volumeLots, 0);
        const totalAskLots = asks.reduce((acc, lv) => acc + lv.volumeLots, 0);
        const bidAskTotal = totalBidLots + totalAskLots;
        const bidRatioPct =
          bidAskTotal > 0 ? round((totalBidLots / bidAskTotal) * 100, 1) : 50;

        // 簡易當日均價估算（以開高低收加權近似，若無完整逐筆成交額時提供參考）
        const vwapEstimate =
          high && low
            ? round((high + low + price * 2) / 4, 2)
            : price;

        let limitStatus = 'normal';
        if (limitUp && price >= limitUp * 0.995) limitStatus = 'near_limit_up';
        else if (limitDown && price <= limitDown * 1.005) limitStatus = 'near_limit_down';

        const parsed = {
          symbol: `TW:${code}`,
          code,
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
        misCache.set(code, { data: parsed, expiresAt: Date.now() + MIS_BATCH_TTL_MS });
        resultMap.set(code, parsed);
      }
    } catch (err) {
      console.warn('TWSE MIS batch fetch failed:', err.message);
    } finally {
      clearTimeout(timer);
    }
  }

  return resultMap;
}

/**
 * 取得美股即時盤中資訊：盤前/盤後延伸報價、VWAP 均價、內外盤動能比與最新分時逐筆流
 */
export async function fetchUsIntradaySnapshot(canonicalSymbol, yahooSymbol) {
  const cached = usIntradayCache.get(yahooSymbol);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?range=1d&interval=1m&includePrePost=true`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Yahoo intraday HTTP ${res.status}`);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result?.meta) throw new Error('Empty Yahoo intraday meta');

    const meta = result.meta;
    const timestamps = result.timestamp || [];
    const q = result.indicators?.quote?.[0] || {};
    const cp = meta.currentTradingPeriod || {};
    const regStart = cp.regular?.start ?? 0;
    const regEnd = cp.regular?.end ?? 0;
    const preStart = cp.pre?.start ?? 0;
    const postEnd = cp.post?.end ?? 0;

    const prevClose = round(meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice ?? 0, 2);
    const regularPrice = round(meta.regularMarketPrice ?? prevClose, 2);
    const regularChange = round(regularPrice - prevClose, 2) ?? 0;
    const regularChangePercent = prevClose > 0 ? round((regularChange / prevClose) * 100, 2) ?? 0 : 0;

    // 計算當日 VWAP 與內外盤估算（以 1 分 K 收盤相對前一根方向判別買賣盤動能）
    let vwapNum = 0;
    let vwapDen = 0;
    let buyVol = 0;
    let sellVol = 0;
    const ticks = [];
    let lastValid = null;
    let prevBarClose = prevClose;

    const etFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const c = q.close?.[i];
      const h = q.high?.[i] ?? c;
      const l = q.low?.[i] ?? c;
      const v = Math.round(q.volume?.[i] ?? 0);
      if (c === null || c === undefined || Number.isNaN(c)) continue;

      const closeVal = round(c, 2);
      const inRegular = regStart && regEnd ? ts >= regStart && ts <= regEnd : true;
      const inPre = preStart && regStart ? ts >= preStart && ts < regStart : false;
      const inPost = regEnd && postEnd ? ts > regEnd && ts <= postEnd : false;

      if (inRegular && v > 0) {
        const tp = ((h ?? c) + (l ?? c) + c) / 3;
        vwapNum += tp * v;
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
        ts,
        time: etFmt.format(new Date(ts * 1000)),
        price: closeVal,
        volume: v,
        unitZh: '股',
        side,
        sessionZh,
      };
      ticks.push(barObj);
      lastValid = { ...barObj, inPre, inPost, inRegular };
    }

    const vwap = vwapDen > 0 ? round(vwapNum / vwapDen, 2) : regularPrice;
    const totalSideVol = buyVol + sellVol;
    const buyPressurePct = totalSideVol > 0 ? round((buyVol / totalSideVol) * 100, 1) : 50;

    // 判斷是否有盤前或盤後最新延伸交易價
    let extendedSession = null;
    let extendedPrice = null;
    let extendedChange = null;
    let extendedChangePercent = null;
    let extendedTime = null;

    if (lastValid && (lastValid.inPre || lastValid.inPost)) {
      extendedSession = lastValid.inPre ? 'PRE_MARKET' : 'POST_MARKET';
      extendedPrice = lastValid.price;
      const baseRef = lastValid.inPost ? regularPrice : prevClose;
      extendedChange = round(extendedPrice - baseRef, 2);
      extendedChangePercent = baseRef > 0 ? round((extendedChange / baseRef) * 100, 2) : 0;
      extendedTime = lastValid.time;
    }

    const sessions = getMarketSessions();
    const data = {
      symbol: canonicalSymbol,
      market: 'US',
      sessionState: sessions.us.state,
      sessionLabelZh: sessions.us.labelZh,
      localTime: lastValid?.time || sessions.us.localTime,
      tzLabelZh: '美東',
      price: regularPrice,
      prevClose,
      change: regularChange,
      changePercent: regularChangePercent,
      open: round(meta.regularMarketOpen ?? ticks[0]?.price ?? regularPrice, 2),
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
      orderBook: null,
      recentTicks: ticks.slice(-15).reverse().map(({ ts: _t, ...rest }) => rest),
      updatedAt: new Date().toISOString(),
    };

    usIntradayCache.set(yahooSymbol, { data, expiresAt: Date.now() + US_INTRADAY_TTL_MS });
    return data;
  } catch (err) {
    console.warn(`US intraday snapshot failed for ${yahooSymbol}:`, err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 針對任意單一標的（TW 或 US）取得完整「盤中即時資訊」結構
 */
export async function getSymbolIntradayInfo(canonicalSymbol, yahooSymbol, market) {
  const sessions = getMarketSessions();
  if (market === 'TW') {
    const code = canonicalSymbol.replace(/^TW:/, '');
    if (!/^\d{4,6}$/.test(code)) {
      return {
        symbol: canonicalSymbol,
        market: 'TW',
        sessionState: sessions.tw.state,
        sessionLabelZh: sessions.tw.labelZh,
        localTime: sessions.tw.localTime,
        tzLabelZh: '台北',
        orderBook: null,
        recentTicks: [],
        updatedAt: new Date().toISOString(),
      };
    }
    const map = await fetchTwseMisQuotes([code]);
    const mis = map.get(code);
    if (!mis) return null;
    return {
      symbol: canonicalSymbol,
      market: 'TW',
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
      vwap: mis.vwap,
      buyPressurePct: mis.orderBook?.bidRatioPct ?? 50,
      orderBook: mis.orderBook,
      recentTicks: mis.recentTicks || [],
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

  // 1. 優先挑選漲跌幅顯著或逼近漲跌停的盤中焦點股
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

  // 2. 補上當日成交最熱絡（爆量）的權值股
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
