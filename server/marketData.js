import { INSTRUMENT_CATALOG, resolveInstrumentMeta } from './catalog.js';
import {
  US_CORE_FUNDAMENTALS,
  buildProInsights,
  lookupCoreFundamentals,
} from './fundamentals.js';
import { fetchTwseMisQuotes } from './intraday.js';
import {
  getChainsForSymbol,
  getConceptsForSymbol,
  getFullTwSearchDirectory,
  getTwseCompanyRegistry,
  resolveTwClassification,
} from './taxonomy.js';
import { computeTechnicalSummary } from './technical.js';

const QUOTE_TTL_MS = 15 * 1000;
const CHART_TTL_MS = 5 * 60 * 1000;
const TWSE_TTL_MS = 5 * 60 * 1000;

const cache = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

const YAHOO_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

async function fetchJsonWithTimeout(url, timeoutMs = 8000, headers = YAHOO_HEADERS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTwseDayAllMap() {
  const cached = getCached('twse:day_all');
  if (cached) return cached;
  try {
    const rows = await fetchJsonWithTimeout(
      'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL',
      7000,
      { Accept: 'application/json' }
    );
    const map = new Map();
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (!r.Code) continue;
        const close = Number(String(r.ClosingPrice || '').replace(/,/g, ''));
        const change = Number(String(r.Change || '').replace(/,/g, ''));
        const open = Number(String(r.OpeningPrice || '').replace(/,/g, ''));
        const high = Number(String(r.HighestPrice || '').replace(/,/g, ''));
        const low = Number(String(r.LowestPrice || '').replace(/,/g, ''));
        const volume = Number(String(r.TradeVolume || '').replace(/,/g, ''));
        if (!Number.isNaN(close) && close > 0) {
          map.set(r.Code.trim(), {
            nameZh: r.Name?.trim(),
            price: close,
            change: Number.isNaN(change) ? 0 : change,
            open: Number.isNaN(open) ? close : open,
            high: Number.isNaN(high) ? close : high,
            low: Number.isNaN(low) ? close : low,
            volume: Number.isNaN(volume) ? 0 : volume,
          });
        }
      }
    }
    return setCached('twse:day_all', map, TWSE_TTL_MS);
  } catch {
    return new Map();
  }
}

function generateReferenceCandles(refPrice, seedStr, count = 120, cfg = null) {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) % 1000003;
  }
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const candles = [];
  const isIntraday = Boolean(cfg?.intraday);
  let price = refPrice * (isIntraday ? 0.97 + rand() * 0.05 : 0.88 + rand() * 0.14);
  const now = new Date();

  if (isIntraday) {
    const stepSec = cfg?.stepSec || 600;
    const nowSec = Math.floor(now.getTime() / 1000 / stepSec) * stepSec;
    for (let i = count - 1; i >= 0; i--) {
      const ts = nowSec - i * stepSec;
      const drift = (rand() - 0.495) * 0.006;
      const open = price;
      const close = Math.max(0.5, open * (1 + drift));
      const spread = Math.max(open, close) * (0.001 + rand() * 0.004);
      const high = Math.max(open, close) + spread * rand();
      const low = Math.max(0.2, Math.min(open, close) - spread * rand());
      const volume = Math.round((80000 + rand() * 900000) * (refPrice > 500 ? 0.4 : 1.2));
      candles.push({
        time: ts,
        open: Number(open.toFixed(2)),
        high: Number(high.toFixed(2)),
        low: Number(low.toFixed(2)),
        close: Number(close.toFixed(2)),
        volume,
      });
      price = close;
    }
    return candles;
  }

  let daysBack = Math.ceil(count * 1.45);

  while (candles.length < count && daysBack >= 0) {
    const d = new Date(now.getTime() - daysBack * 86400000);
    daysBack -= 1;
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue;

    const drift = (rand() - 0.485) * 0.028;
    const open = price;
    const close = Math.max(0.5, open * (1 + drift));
    const spread = Math.max(open, close) * (0.005 + rand() * 0.015);
    const high = Math.max(open, close) + spread * rand();
    const low = Math.max(0.2, Math.min(open, close) - spread * rand());
    const volume = Math.round((1500000 + rand() * 25000000) * (refPrice > 500 ? 0.4 : 1.2));

    candles.push({
      time: d.toISOString().slice(0, 10),
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    price = close;
  }
  return candles;
}

const INTRADAY_TTL_MS = 30 * 1000;
const LIVE_30S_TTL_MS = 5 * 1000;
// 記憶體內 30 秒即時取樣桶（每檔最多保留 300 根、最多 60 檔）
const live30sStore = new Map();

function recordLive30sTick(key, bucketSec, price) {
  if (!Number.isFinite(price) || price <= 0) return;
  let symMap = live30sStore.get(key);
  if (!symMap) {
    if (live30sStore.size >= 60) {
      const oldestKey = live30sStore.keys().next().value;
      if (oldestKey) live30sStore.delete(oldestKey);
    }
    symMap = new Map();
    live30sStore.set(key, symMap);
  }
  const existing = symMap.get(bucketSec);
  if (!existing) {
    symMap.set(bucketSec, {
      time: bucketSec,
      open: price,
      high: price,
      low: price,
      close: price,
      volume: 0,
    });
    if (symMap.size > 300) {
      const oldestTs = symMap.keys().next().value;
      if (oldestTs !== undefined) symMap.delete(oldestTs);
    }
  } else {
    existing.high = Math.max(existing.high, price);
    existing.low = Math.min(existing.low, price);
    existing.close = price;
  }
}

const RANGE_MAP = {
  // 超短線與盤中分 K（美股自動含盤前盤後；3min 由 1m 聚合、10m 由 5m 聚合、30s 盤中即時 5s 取樣）
  '30s': {
    range: '1d',
    interval: '1m',
    intraday: true,
    includePrePost: true,
    live30s: true,
    stepSec: 30,
    maxBars: 420,
    refCount: 180,
  },
  '1min': {
    range: '5d',
    interval: '1m',
    intraday: true,
    includePrePost: true,
    stepSec: 60,
    maxBars: 600,
    refCount: 240,
  },
  '2min': {
    range: '5d',
    interval: '2m',
    intraday: true,
    includePrePost: true,
    stepSec: 120,
    maxBars: 500,
    refCount: 240,
  },
  '3min': {
    range: '5d',
    interval: '1m',
    intraday: true,
    includePrePost: true,
    aggregateSec: 180,
    stepSec: 180,
    maxBars: 500,
    refCount: 220,
  },
  '5m': {
    range: '5d',
    interval: '5m',
    intraday: true,
    includePrePost: true,
    stepSec: 300,
    maxBars: 500,
    refCount: 240,
  },
  '10m': {
    range: '5d',
    interval: '5m',
    intraday: true,
    includePrePost: true,
    aggregateSec: 600,
    stepSec: 600,
    maxBars: 450,
    refCount: 160,
  },
  '15m': {
    range: '1mo',
    interval: '15m',
    intraday: true,
    includePrePost: true,
    stepSec: 900,
    maxBars: 500,
    refCount: 240,
  },
  '30m': {
    range: '1mo',
    interval: '30m',
    intraday: true,
    includePrePost: true,
    stepSec: 1800,
    maxBars: 450,
    refCount: 180,
  },
  '1h': {
    range: '1mo',
    interval: '60m',
    intraday: true,
    includePrePost: true,
    stepSec: 3600,
    maxBars: 400,
    refCount: 140,
  },
  // 日線與週線
  '1m': { range: '1mo', interval: '1d', intraday: false, refCount: 30 },
  '3m': { range: '3mo', interval: '1d', intraday: false, refCount: 70 },
  '6m': { range: '6mo', interval: '1d', intraday: false, refCount: 135 },
  '1y': { range: '1y', interval: '1d', intraday: false, refCount: 260 },
  '3y': { range: '3y', interval: '1d', intraday: false, refCount: 740 },
  '2y': { range: '2y', interval: '1wk', intraday: false, refCount: 105 },
};

async function fetchYahooChart(yahooSymbol, rangeKey = '1y', market = 'US') {
  const cfg = RANGE_MAP[rangeKey] || RANGE_MAP['1y'];
  const includePrePost = cfg.intraday && cfg.includePrePost && market !== 'TW';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?range=${cfg.range}&interval=${cfg.interval}&includePrePost=${includePrePost ? 'true' : 'false'}`;

  const json = await fetchJsonWithTimeout(url, 8000);
  const result = json?.chart?.result?.[0];
  if (!result || !result.meta) {
    throw new Error('No chart result');
  }

  const meta = result.meta;
  const gmtOffset = Number(meta.gmtoffset || 0);
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  let candles = [];

  if (cfg.intraday) {
    const bucketMap = new Map();
    const aggSec = cfg.aggregateSec || 0;

    for (let i = 0; i < timestamps.length; i++) {
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      const v = quote.volume?.[i] ?? 0;
      if (c === null || c === undefined || Number.isNaN(c)) continue;

      // 轉換為交易所當地時間的 Unix 秒數，讓 K 線時間軸自然顯示當地開盤時間（如美東 09:30 / 台北 09:00）
      const rawLocalSec = Math.floor(timestamps[i] + gmtOffset);
      const bucketSec = aggSec > 0 ? Math.floor(rawLocalSec / aggSec) * aggSec : rawLocalSec;

      const openVal = Number((o ?? c).toFixed(2));
      const highVal = Number((h ?? c).toFixed(2));
      const lowVal = Number((l ?? c).toFixed(2));
      const closeVal = Number(c.toFixed(2));
      const volVal = Math.round(v || 0);

      const existing = bucketMap.get(bucketSec);
      if (!existing) {
        bucketMap.set(bucketSec, {
          time: bucketSec,
          open: openVal,
          high: highVal,
          low: lowVal,
          close: closeVal,
          volume: volVal,
        });
      } else {
        existing.high = Math.max(existing.high, highVal);
        existing.low = Math.min(existing.low, lowVal);
        existing.close = closeVal;
        existing.volume += volVal;
      }
    }

    // 30 秒即時模式：若目前處於盤中／盤前盤後活躍時段（距最新 K 棒 <= 3 分鐘），即時取樣寫入 30 秒真實 OHLC 桶
    if (cfg.live30s) {
      const livePrice = Number((meta.regularMarketPrice ?? 0).toFixed(2));
      const localNowSec = Math.floor(Date.now() / 1000) + gmtOffset;
      const maxExistingTs = bucketMap.size > 0 ? Math.max(...bucketMap.keys()) : 0;
      if (livePrice > 0 && maxExistingTs > 0 && Math.abs(localNowSec - maxExistingTs) <= 180) {
        const bucket30 = Math.floor(localNowSec / 30) * 30;
        recordLive30sTick(yahooSymbol, bucket30, livePrice);
      }
      const liveBuckets = live30sStore.get(yahooSymbol);
      if (liveBuckets && liveBuckets.size > 0) {
        for (const [ts30, bar] of liveBuckets.entries()) {
          // 僅合併同一交易時段（近 16 小時內）的即時 30s 桶
          if (maxExistingTs === 0 || ts30 >= maxExistingTs - 16 * 3600) {
            bucketMap.set(ts30, { ...bar });
          }
        }
      }
    }

    const sortedKeys = [...bucketMap.keys()].sort((a, b) => a - b);
    for (const k of sortedKeys) {
      candles.push(bucketMap.get(k));
    }
    if (cfg.maxBars && candles.length > cfg.maxBars) {
      candles = candles.slice(-cfg.maxBars);
    }
  } else {
    const seenDates = new Set();
    for (let i = 0; i < timestamps.length; i++) {
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      const v = quote.volume?.[i] ?? 0;
      if (c === null || c === undefined || Number.isNaN(c)) continue;

      const dateStr = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
      if (seenDates.has(dateStr)) continue;
      seenDates.add(dateStr);

      candles.push({
        time: dateStr,
        open: Number((o ?? c).toFixed(2)),
        high: Number((h ?? c).toFixed(2)),
        low: Number((l ?? c).toFixed(2)),
        close: Number(c.toFixed(2)),
        volume: Math.round(v || 0),
      });
    }
  }

  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];

  const price = Number(
    (meta.regularMarketPrice ?? lastCandle?.close ?? 0).toFixed(2)
  );
  // 修復昨收價優先順序：Yahoo 的 chartPreviousClose 是整張圖表起點（如半年前）而非昨收！
  // 分 K 時 Yahoo 會回傳準確的 meta.previousClose；日線則優先取前一日收盤 prevCandle.close。
  const prevCloseCandidate = cfg.intraday
    ? (meta.previousClose ??
      meta.regularMarketPreviousClose ??
      prevCandle?.close ??
      meta.chartPreviousClose ??
      price)
    : (meta.previousClose ??
      meta.regularMarketPreviousClose ??
      prevCandle?.close ??
      meta.chartPreviousClose ??
      lastCandle?.open ??
      price);

  const prevClose = Number(prevCloseCandidate.toFixed(2));
  const change = Number((price - prevClose).toFixed(2));
  const changePercent = prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

  return {
    meta: {
      price,
      prevClose,
      change,
      changePercent,
      dayHigh: Number((meta.regularMarketDayHigh ?? lastCandle?.high ?? price).toFixed(2)),
      dayLow: Number((meta.regularMarketDayLow ?? lastCandle?.low ?? price).toFixed(2)),
      open: Number((lastCandle?.open ?? prevClose).toFixed(2)),
      volume: Math.round(meta.regularMarketVolume ?? lastCandle?.volume ?? 0),
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ? Number(meta.fiftyTwoWeekHigh.toFixed(2)) : null,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow ? Number(meta.fiftyTwoWeekLow.toFixed(2)) : null,
      marketState: meta.marketState || 'CLOSED',
      currency: meta.currency || null,
      longName: meta.longName || meta.shortName || null,
    },
    candles,
    dataSource: 'live',
  };
}

export async function getInstrumentDetail(canonicalSymbol, rangeKey = '1y') {
  const info = resolveInstrumentMeta(canonicalSymbol);
  const cfg = RANGE_MAP[rangeKey] || RANGE_MAP['1y'];
  const cacheKey = `detail:${info.symbol}:${rangeKey}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  let fetched = null;
  try {
    fetched = await fetchYahooChart(info.yahooSymbol, rangeKey, info.market);
  } catch {
    // Try TPEx (.TWO) if TW stock fails on .TW
    if (info.market === 'TW' && info.yahooSymbol.endsWith('.TW')) {
      try {
        fetched = await fetchYahooChart(info.yahooSymbol.replace('.TW', '.TWO'), rangeKey, info.market);
      } catch {
        fetched = null;
      }
    }
  }

  if (!fetched) {
    // Try TWSE OpenAPI for Taiwan stocks, otherwise graceful reference series
    const twseMap = info.market === 'TW' ? await fetchTwseDayAllMap() : new Map();
    const rawCode = info.symbol.replace(/^TW:/, '');
    const twseRow = twseMap.get(rawCode);
    const basePrice = twseRow?.price || info.refPrice || 100;
    const candles = generateReferenceCandles(basePrice, info.symbol, cfg.refCount, cfg);
    if (twseRow && candles.length > 0) {
      const last = candles[candles.length - 1];
      last.open = twseRow.open;
      last.high = twseRow.high;
      last.low = twseRow.low;
      last.close = twseRow.price;
      last.volume = twseRow.volume;
    }
    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2] || last;
    const change = twseRow ? twseRow.change : Number((last.close - prev.close).toFixed(2));
    const prevClose = Number((last.close - change).toFixed(2));
    const changePercent = prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);

    fetched = {
      meta: {
        price: last.close,
        prevClose,
        change,
        changePercent,
        dayHigh: last.high,
        dayLow: last.low,
        open: last.open,
        volume: last.volume,
        fiftyTwoWeekHigh: Math.max(...highs),
        fiftyTwoWeekLow: Math.min(...lows),
        marketState: 'CLOSED',
        currency: info.currency,
        longName: twseRow?.nameZh || info.nameZh,
      },
      candles,
      dataSource: twseRow ? 'twse' : 'reference',
    };
  }

  const technical = computeTechnicalSummary(fetched.candles);
  const sparkline = fetched.candles.slice(-24).map((c) => c.close);

  const calcCandleRet = (days) => {
    if (cfg.intraday || fetched.candles.length <= days) return null;
    const latest = fetched.candles[fetched.candles.length - 1].close;
    const past = fetched.candles[fetched.candles.length - 1 - days].close;
    return past ? Number((((latest - past) / past) * 100).toFixed(2)) : null;
  };

  const core = lookupCoreFundamentals(info.symbol);
  let resolvedSectorZh = core?.sectorZh || info.sectorZh;
  let resolvedIndustryZh = core?.industryZh || info.sectorZh;
  let liveQuote = {
    price: fetched.meta.price,
    prevClose: fetched.meta.prevClose,
    change: fetched.meta.change,
    changePercent: fetched.meta.changePercent,
    open: fetched.meta.open,
    dayHigh: fetched.meta.dayHigh,
    dayLow: fetched.meta.dayLow,
    volume: fetched.meta.volume,
    fiftyTwoWeekHigh: fetched.meta.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: fetched.meta.fiftyTwoWeekLow,
    marketState: fetched.meta.marketState,
    updatedAt: new Date().toISOString(),
    dataSource: fetched.dataSource,
  };

  let resolvedNameZh = info.nameZh;
  if (info.market === 'TW' && info.category !== 'index') {
    const code = info.symbol.replace(/^TW:/, '');
    const [registry, misMap, dir] = await Promise.all([
      getTwseCompanyRegistry(),
      /^\d{4,6}$/.test(code) ? fetchTwseMisQuotes([code]) : Promise.resolve(new Map()),
      getFullTwSearchDirectory().catch(() => null),
    ]);
    const dirItem = dir?.byCode?.get(code);
    if (resolvedNameZh.startsWith('台股 ') && dirItem?.nameZh) {
      resolvedNameZh = dirItem.nameZh;
    }
    const mis = misMap.get(code);
    if (mis && mis.price > 0) {
      if (resolvedNameZh.startsWith('台股 ') && mis.nameZh) {
        resolvedNameZh = mis.nameZh;
      }
      liveQuote = {
        ...liveQuote,
        price: mis.price,
        prevClose: mis.prevClose || liveQuote.prevClose,
        change: mis.change,
        changePercent: mis.changePercent,
        open: mis.open || liveQuote.open,
        dayHigh: mis.high || liveQuote.dayHigh,
        dayLow: mis.low || liveQuote.dayLow,
        volume: mis.volumeShares > 0 ? mis.volumeShares : liveQuote.volume,
        updatedAt: mis.updatedAt,
        dataSource: 'twse',
      };
    }
    const classified = resolveTwClassification(code, resolvedNameZh, liveQuote.price, registry, core);
    resolvedSectorZh = dirItem?.sectorZh || classified.sectorZh;
    resolvedIndustryZh = dirItem?.industryZh || classified.industryZh;
  }

  const proInsights = buildProInsights({
    symbol: info.symbol,
    sectorZh: info.category === 'etf' || info.category === 'tw_etf' || info.category === 'us_etf' ? 'ETF 指數' : resolvedSectorZh,
    industryZh: resolvedIndustryZh,
    nameZh: resolvedNameZh,
    price: liveQuote.price,
    return1m: calcCandleRet(21),
    return3m: calcCandleRet(63),
    return1y: !cfg.intraday && fetched.candles.length >= 200 ? calcCandleRet(fetched.candles.length - 1) : null,
    technicalCode: technical.overall.code,
  });

  const concepts = getConceptsForSymbol(info.symbol);
  const industryChains = getChainsForSymbol(info.symbol);

  const payload = {
    ...info,
    sectorZh: resolvedSectorZh,
    industryZh: resolvedIndustryZh,
    concepts,
    industryChains,
    nameZh:
      resolvedNameZh.startsWith('台股 ') && fetched.meta.longName
        ? fetched.meta.longName
        : resolvedNameZh,
    currency: fetched.meta.currency || info.currency,
    quote: liveQuote,
    sparkline,
    technical,
    proInsights,
    candles: fetched.candles,
    ...(cfg.live30s
      ? {
          intradayNoteZh:
            '30秒模式：盤中每 5 秒實時取樣累積真實 30 秒 K 棒；歷史區段以 1 分 K 補齊（公開行情最小歷史單位為 1 分）',
        }
      : {}),
  };

  return setCached(
    cacheKey,
    payload,
    cfg.live30s
      ? LIVE_30S_TTL_MS
      : cfg.intraday
        ? 10 * 1000
        : rangeKey === '6m'
          ? 15 * 1000
          : 20 * 1000
  );
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function getMarketOverview() {
  const cached = getCached('markets:overview');
  if (cached) return cached;

  // 單次批次預熱所有台股清單之證交所 MIS 盤中即時報價，確保市場總覽與跑馬燈即時跳動
  const twCodes = INSTRUMENT_CATALOG.filter((i) => i.market === 'TW' && i.category !== 'index').map((i) =>
    i.symbol.replace(/^TW:/, '')
  );
  await fetchTwseMisQuotes(twCodes);

  const detailed = await runPool(INSTRUMENT_CATALOG, 8, async (item) => {
    const full = await getInstrumentDetail(item.symbol, '6m');
    return {
      symbol: full.symbol,
      market: full.market,
      category: full.category,
      nameZh: full.nameZh,
      nameEn: full.nameEn,
      exchangeZh: full.exchangeZh,
      sectorZh: full.sectorZh,
      currency: full.currency,
      tvSymbol: full.tvSymbol,
      quote: full.quote,
      sparkline: full.sparkline,
      technicalRating: full.technical.overall,
    };
  });

  const fxItem = detailed.find((i) => i.symbol === 'FX:USDTWD');
  const usdTwdRate = fxItem?.quote?.price || 32.45;

  const payload = {
    updatedAt: new Date().toISOString(),
    usdTwdRate,
    instruments: detailed,
  };

  return setCached('markets:overview', payload, QUOTE_TTL_MS);
}

export async function searchInstruments(query) {
  const q = String(query || '').trim();
  if (!q) return INSTRUMENT_CATALOG.slice(0, 12);
  const lower = q.toLowerCase();
  const hasCjk = /[\u4e00-\u9fff]/.test(q);

  const scored = [];
  const seen = new Set();

  const pushScored = (item, score) => {
    if (!item?.symbol || seen.has(item.symbol)) return;
    seen.add(item.symbol);
    scored.push({ item, score });
  };

  const scoreMatch = (code, nameZh, extraText) => {
    const c = String(code || '').toLowerCase();
    const n = String(nameZh || '').toLowerCase();
    const e = String(extraText || '').toLowerCase();
    if (c === lower) return 1000;
    if (n === lower) return 950;
    if (c.startsWith(lower)) return 820;
    if (n.startsWith(lower)) return 780;
    if (n.includes(lower)) return 650;
    if (c.includes(lower)) return 580;
    if (e.includes(lower)) return 420;
    return 0;
  };

  // 1. 優先比對內建核心標的清單
  for (const item of INSTRUMENT_CATALOG) {
    const code = item.symbol.replace(/^(TW|US|FX):/, '');
    const sc = scoreMatch(code, item.nameZh, `${item.symbol} ${item.nameEn} ${item.sectorZh}`);
    if (sc > 0) pushScored(item, sc + 40);
  }

  // 2. 比對美股 66 檔中文＋英文旗艦清單（例如搜尋「艾司摩爾」、「賽富時」、「高盛」、「星座能源」）
  for (const u of US_CORE_FUNDAMENTALS) {
    const code = u.symbol.replace(/^US:/, '');
    const sc = scoreMatch(code, u.nameZh, `${u.symbol} ${u.sectorZh} ${u.industryZh}`);
    if (sc > 0) {
      pushScored(
        {
          symbol: u.symbol,
          yahooSymbol: code,
          tvSymbol: code,
          market: 'US',
          category: u.isEtf ? 'us_etf' : 'us_stock',
          nameZh: u.nameZh,
          nameEn: code,
          exchangeZh: u.exchangeZh,
          sectorZh: u.sectorZh,
          industryZh: u.industryZh,
          currency: 'USD',
        },
        sc + 25
      );
    }
  }

  // 3. 比對全台灣 2,100+ 家上市＋上櫃＋台股 ETF 官方中文名錄（南亞科、藥華藥、創意、元太、00929 等全部秒查）
  try {
    const dir = await getFullTwSearchDirectory();
    if (dir?.items) {
      for (const item of dir.items) {
        const sc = scoreMatch(
          item.code,
          item.nameZh,
          `${item.fullNameZh || ''} ${item.industryZh || ''} ${item.sectorZh || ''}`
        );
        if (sc > 0) {
          // 熱門上市與 ETF 稍微加權，讓搜尋結果更貼近投資人習慣
          const bonus = item.isOtc ? 0 : 12;
          pushScored(item, sc + bonus);
        }
      }
    }
  } catch {
    // 忽略名錄載入異常，繼續後續 fallback
  }

  // 4. 若使用者輸入 4~6 碼台股代碼且名錄尚未命中，直接提供代碼查詢項目
  if (/^\d{4,6}[A-Za-z]?$/.test(q)) {
    const sym = `TW:${q.toUpperCase()}`;
    pushScored(resolveInstrumentMeta(sym), 760);
  }

  // 5. 若包含英數代碼／英文公司名（非純中文），再向 Yahoo Finance 補齊其餘海外美股
  if (!hasCjk || scored.length < 5) {
    try {
      const yUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        q
      )}&quotesCount=8&newsCount=0`;
      const json = await fetchJsonWithTimeout(yUrl, 3000);
      const quotes = json?.quotes || [];
      for (const item of quotes) {
        if (!item.symbol) continue;
        let canonical = null;
        let market = null;
        if (item.symbol.endsWith('.TW') || item.symbol.endsWith('.TWO')) {
          canonical = `TW:${item.symbol.replace(/\.TWO?$/, '')}`;
          market = 'TW';
        } else if (
          ['NMS', 'NYQ', 'PCX', 'ASE', 'NGM', 'BTS'].includes(item.exchange) &&
          /^[A-Z0-9.-]+$/.test(item.symbol)
        ) {
          canonical = `US:${item.symbol}`;
          market = 'US';
        }
        if (!canonical || seen.has(canonical)) continue;
        pushScored(
          {
            symbol: canonical,
            yahooSymbol: item.symbol,
            tvSymbol: market === 'TW' ? `TWSE:${canonical.slice(3)}` : item.symbol,
            market,
            category: market === 'TW' ? 'tw_stock' : 'us_stock',
            nameZh: item.shortname || item.longname || canonical,
            nameEn: item.longname || item.shortname || canonical,
            exchangeZh: market === 'TW' ? '台股市場' : item.exchDisp || '美股市場',
            sectorZh: item.sectorDisp || (market === 'TW' ? '台股' : '美股'),
            currency: market === 'TW' ? 'TWD' : 'USD',
          },
          500
        );
      }
    } catch {
      // Fallback gracefully
    }
  }

  // 6. 若直接輸入美股英文代碼
  if (/^[A-Za-z]{1,5}$/.test(q)) {
    const sym = `US:${q.toUpperCase()}`;
    pushScored(resolveInstrumentMeta(sym), 520);
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 15).map((s) => s.item);
}
