import { INSTRUMENT_CATALOG } from './catalog.js';
import {
  TW_CORE_FUNDAMENTALS,
  US_CORE_FUNDAMENTALS,
  buildProInsights,
} from './fundamentals.js';
import { getInstrumentDetail } from './marketData.js';

const SCREENER_TTL_MS = 5 * 60 * 1000;
const screenerCache = new Map();

function getCached(key) {
  const entry = screenerCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    screenerCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs = SCREENER_TTL_MS) {
  screenerCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

async function fetchJson(url, timeoutMs = 8000, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function inferTwSector(code, nameZh) {
  if (TW_CORE_FUNDAMENTALS[code]) return TW_CORE_FUNDAMENTALS[code];
  if (code.startsWith('00')) return { sectorZh: 'ETF 指數', industryZh: '台股 ETF' };
  if (code.startsWith('28') || code.startsWith('58')) return { sectorZh: '金融', industryZh: '金融保險' };
  if (code.startsWith('26')) return { sectorZh: '航運', industryZh: '航運運輸' };
  if (code.startsWith('11') || code.startsWith('12') || code.startsWith('13') || code.startsWith('14')) {
    return { sectorZh: '傳產原物料', industryZh: '傳產製造' };
  }
  if (code.startsWith('20')) return { sectorZh: '傳產原物料', industryZh: '鋼鐵金屬' };
  if (code.startsWith('25')) return { sectorZh: '營建不動產', industryZh: '營建地產' };
  if (code.startsWith('17') || code.startsWith('41') || code.startsWith('64')) {
    return { sectorZh: '醫療保健', industryZh: '生技醫療' };
  }
  if (nameZh && (nameZh.includes('金') || nameZh.includes('銀') || nameZh.includes('保'))) {
    return { sectorZh: '金融', industryZh: '金融保險' };
  }
  return { sectorZh: '科技', industryZh: '電子與半導體' };
}

function parseNum(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function attachInsightsToRow(row) {
  const insights = buildProInsights({
    symbol: row.symbol,
    sectorZh: row.sectorZh,
    price: row.price,
    pe: row.pe,
    pb: row.pb,
    peg: row.peg,
    divYield: row.divYield,
    beta: row.beta,
    return1m: row.return1m,
    return3m: row.return3m,
    return1y: row.return1y,
    technicalCode: row.technicalCode,
  });

  return {
    ...row,
    ps: insights.ps,
    evEbitda: insights.evEbitda,
    grossMargin: insights.grossMargin,
    operatingMargin: insights.operatingMargin,
    netMargin: insights.netMargin,
    roe: insights.roe,
    roa: insights.roa,
    revGrowth: insights.revGrowth,
    epsGrowth: insights.epsGrowth,
    debtToEquity: insights.debtToEquity,
    currentRatio: insights.currentRatio,
    payoutRatio: insights.payoutRatio,
    divStreakYears: insights.divStreakYears,
    hasFullFundamentals: insights.hasFullFundamentals,
    fairValue: insights.fairValue?.fairValue ?? null,
    fairValueLow: insights.fairValue?.fairValueLow ?? null,
    fairValueHigh: insights.fairValue?.fairValueHigh ?? null,
    fairValueUpsidePct: insights.fairValue?.fairValueUpsidePct ?? null,
    fairValueLabelZh: insights.fairValue?.fairValueLabelZh ?? '—',
    healthScore: insights.health?.healthScore ?? null,
    healthLabelZh: insights.health?.healthLabelZh ?? '—',
    healthBreakdown: insights.health?.breakdown ?? null,
    piotroskiScore: insights.piotroskiScore,
  };
}

async function fetchTwseLiveScreenerRows() {
  const [dayAllRes, bwibbuRes] = await Promise.allSettled([
    fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', 7000),
    fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL', 7000),
  ]);

  const dayRows = dayAllRes.status === 'fulfilled' && Array.isArray(dayAllRes.value) ? dayAllRes.value : [];
  const bwRows = bwibbuRes.status === 'fulfilled' && Array.isArray(bwibbuRes.value) ? bwibbuRes.value : [];

  const bwMap = new Map();
  for (const r of bwRows) {
    if (!r.Code) continue;
    bwMap.set(String(r.Code).trim(), {
      pe: parseNum(r.PEratio),
      divYield: parseNum(r.DividendYield),
      pb: parseNum(r.PBratio),
    });
  }

  const out = [];
  for (const r of dayRows) {
    const code = String(r.Code || '').trim();
    if (!/^\d{4,6}$/.test(code)) continue;
    const price = parseNum(r.ClosingPrice);
    if (!price || price <= 0) continue;

    const change = parseNum(r.Change) ?? 0;
    const prevClose = price - change;
    const changePercent = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
    const volume = parseNum(r.TradeVolume) ?? 0;
    const tradeValue = parseNum(r.TradeValue) ?? 0;
    const nameZh = String(r.Name || code).trim();
    const bw = bwMap.get(code) || {};
    const feat = TW_CORE_FUNDAMENTALS[code];
    const inferred = inferTwSector(code, nameZh);

    const high = parseNum(r.HighestPrice) ?? price;
    const low = parseNum(r.LowestPrice) ?? price;
    const rangePos = high > low ? (price - low) / (high - low) : 0.5;
    let techCode = 'neutral';
    let techLabelZh = '中立';
    if (changePercent >= 2.5 && rangePos >= 0.7) {
      techCode = 'strong_buy';
      techLabelZh = '強力買進';
    } else if (changePercent >= 0.6) {
      techCode = 'buy';
      techLabelZh = '買進';
    } else if (changePercent <= -2.5 && rangePos <= 0.3) {
      techCode = 'strong_sell';
      techLabelZh = '強力賣出';
    } else if (changePercent <= -0.6) {
      techCode = 'sell';
      techLabelZh = '賣出';
    }

    const rsiProxy = Number(Math.max(18, Math.min(84, 50 + changePercent * 4.5)).toFixed(1));
    const marketCapB =
      feat?.marketCapB ?? (tradeValue > 0 ? Number(Math.max(2, (tradeValue / 1e8) * 12).toFixed(1)) : null);

    out.push(
      attachInsightsToRow({
        symbol: `TW:${code}`,
        code,
        market: 'TW',
        nameZh,
        exchangeZh: code.startsWith('00') ? '台股 ETF' : '台灣證交所',
        sectorZh: inferred.sectorZh,
        industryZh: inferred.industryZh,
        currency: 'TWD',
        price,
        change,
        changePercent,
        volume,
        marketCapB,
        pe: bw.pe ?? feat?.pe ?? null,
        pb: bw.pb ?? feat?.pb ?? null,
        divYield: bw.divYield ?? feat?.divYield ?? null,
        peg: feat?.peg ?? null,
        beta: feat?.beta ?? null,
        return1w: null,
        return1m: null,
        return3m: null,
        returnYtd: null,
        return1y: null,
        distFrom52wHighPct: null,
        distFrom52wLowPct: null,
        rsi14: rsiProxy,
        tdType: 'none',
        tdCount: 0,
        tdTagZh: '—',
        bollPercentB: null,
        bollPositionZh: '—',
        nxBlueAboveYellow: null,
        nxActionZh: '—',
        supertrendBull: null,
        technicalCode: techCode,
        technicalLabelZh: techLabelZh,
        dataSource: 'twse',
        featuredRank: feat ? 1 : 0,
      })
    );
  }

  return out;
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

function calcReturnPct(candles, tradingDaysAgo) {
  if (!candles || candles.length <= tradingDaysAgo) return null;
  const latest = candles[candles.length - 1].close;
  const past = candles[candles.length - 1 - tradingDaysAgo].close;
  if (!past) return null;
  return Number((((latest - past) / past) * 100).toFixed(2));
}

function calcYtdReturnPct(candles) {
  if (!candles || candles.length < 2) return null;
  const latest = candles[candles.length - 1];
  const latestYear = String(latest.time).slice(0, 4);
  if (!/^\d{4}$/.test(latestYear)) return null;
  const firstOfYear = candles.find((c) => String(c.time).startsWith(latestYear));
  if (!firstOfYear || !firstOfYear.close) return null;
  return Number((((latest.close - firstOfYear.close) / firstOfYear.close) * 100).toFixed(2));
}

function extractRsi(technical) {
  const row = technical?.oscillators?.find((o) => o.nameZh.includes('RSI'));
  return row ? row.value : null;
}

function buildChartEnrichedFields(detail) {
  const candles = detail.candles || [];
  const price = detail.quote.price;
  const high52 =
    detail.quote.fiftyTwoWeekHigh ||
    (candles.length ? Math.max(...candles.map((c) => c.high)) : price);
  const low52 =
    detail.quote.fiftyTwoWeekLow ||
    (candles.length ? Math.min(...candles.map((c) => c.low)) : price);

  const distFrom52wHighPct =
    high52 > 0 ? Number((((price - high52) / high52) * 100).toFixed(2)) : null;
  const distFrom52wLowPct =
    low52 > 0 ? Number((((price - low52) / low52) * 100).toFixed(2)) : null;

  const td = detail.technical?.tdSequential?.summary;
  const boll = detail.technical?.bollinger?.summary;
  const nx = detail.technical?.nxRibbon?.summary;
  const st = detail.technical?.supertrend?.summary;

  return {
    return1w: calcReturnPct(candles, 5),
    return1m: calcReturnPct(candles, 21),
    return3m: calcReturnPct(candles, 63),
    returnYtd: calcYtdReturnPct(candles),
    return1y: candles.length >= 200 ? calcReturnPct(candles, candles.length - 1) : null,
    distFrom52wHighPct,
    distFrom52wLowPct,
    rsi14: extractRsi(detail.technical),
    tdType: td?.currentType || 'none',
    tdCount: td?.currentCount || 0,
    tdTagZh: td?.shortTagZh || '—',
    bollPercentB: boll ? Number((boll.percentB * 100).toFixed(1)) : null,
    bollPositionZh: boll?.actionZh || '—',
    nxBlueAboveYellow: nx ? Boolean(nx.blueAboveYellow) : null,
    nxActionZh: nx?.actionZh || '—',
    supertrendBull: st ? st.direction === 1 : null,
    technicalCode: detail.technical.overall.code,
    technicalLabelZh: detail.technical.overall.labelZh,
  };
}

export async function getScreenerUniverse() {
  const cached = getCached('screener:universe');
  if (cached) return cached;

  // 1. Fetch all live TWSE rows in parallel with US screener universe (1y for full YTD/1Y/NX/Vegas)
  const [twseLiveRows, usEnriched] = await Promise.all([
    fetchTwseLiveScreenerRows(),
    runPool(US_CORE_FUNDAMENTALS, 8, async (u) => {
      const detail = await getInstrumentDetail(u.symbol, '1y');
      const chartFields = buildChartEnrichedFields(detail);

      return attachInsightsToRow({
        symbol: u.symbol,
        code: u.symbol.replace(/^US:/, ''),
        market: 'US',
        nameZh: u.nameZh,
        exchangeZh: u.exchangeZh,
        sectorZh: u.sectorZh,
        industryZh: u.industryZh,
        currency: 'USD',
        price: detail.quote.price,
        change: detail.quote.change,
        changePercent: detail.quote.changePercent,
        volume: detail.quote.volume,
        marketCapB: u.marketCapB,
        pe: u.pe,
        pb: u.pb,
        divYield: u.divYield,
        peg: u.peg,
        beta: u.beta,
        ...chartFields,
        dataSource: detail.quote.dataSource,
        featuredRank: 1,
      });
    }),
  ]);

  // 2. Enrich featured TW catalog stocks with real 1y returns, RSI, TD9, Bollinger, NX & technical rating
  const twCatalog = INSTRUMENT_CATALOG.filter((i) => i.market === 'TW' && i.category !== 'index');
  const twFeaturedEnriched = await runPool(twCatalog, 6, async (item) => {
    const detail = await getInstrumentDetail(item.symbol, '1y');
    const code = item.symbol.replace(/^TW:/, '');
    const feat = TW_CORE_FUNDAMENTALS[code] || inferTwSector(code, item.nameZh);
    const chartFields = buildChartEnrichedFields(detail);

    return {
      symbol: item.symbol,
      code,
      market: 'TW',
      nameZh: item.nameZh,
      exchangeZh: item.exchangeZh,
      sectorZh: feat.sectorZh,
      industryZh: feat.industryZh,
      currency: 'TWD',
      price: detail.quote.price,
      change: detail.quote.change,
      changePercent: detail.quote.changePercent,
      volume: detail.quote.volume,
      marketCapB: feat.marketCapB ?? null,
      pe: feat.pe ?? null,
      pb: feat.pb ?? null,
      divYield: feat.divYield ?? null,
      peg: feat.peg ?? null,
      beta: feat.beta ?? null,
      ...chartFields,
      dataSource: detail.quote.dataSource,
      featuredRank: 2,
    };
  });

  // Merge TWSE live fundamentals (PE / PB / Yield) into featured TW rows and recompute Pro Insights
  const twMap = new Map();
  for (const row of twseLiveRows) {
    twMap.set(row.symbol, row);
  }
  for (const featRow of twFeaturedEnriched) {
    const live = twMap.get(featRow.symbol);
    twMap.set(
      featRow.symbol,
      attachInsightsToRow({
        ...featRow,
        pe: live?.pe ?? featRow.pe,
        pb: live?.pb ?? featRow.pb,
        divYield: live?.divYield ?? featRow.divYield,
      })
    );
  }

  const twSorted = [...twMap.values()]
    .sort((a, b) => {
      if (b.featuredRank !== a.featuredRank) return b.featuredRank - a.featuredRank;
      return (b.volume || 0) - (a.volume || 0);
    })
    .slice(0, 350);

  const allRows = [...twSorted, ...usEnriched];
  const sectors = [...new Set(allRows.map((r) => r.sectorZh).filter(Boolean))].sort();
  const exchanges = [...new Set(allRows.map((r) => r.exchangeZh).filter(Boolean))].sort();

  const payload = {
    updatedAt: new Date().toISOString(),
    totalCount: allRows.length,
    twCount: twSorted.length,
    usCount: usEnriched.length,
    sectors,
    exchanges,
    rows: allRows,
  };

  return setCached('screener:universe', payload);
}
