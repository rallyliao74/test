import { INSTRUMENT_CATALOG } from './catalog.js';
import {
  TW_CORE_FUNDAMENTALS,
  US_CORE_FUNDAMENTALS,
  buildProInsights,
} from './fundamentals.js';
import { fetchTwseMisQuotes } from './intraday.js';
import { getInstrumentDetail } from './marketData.js';
import {
  getChainsForSymbol,
  getConceptsForSymbol,
  getTwseCompanyRegistry,
  resolveTwClassification,
} from './taxonomy.js';

const SCREENER_TTL_MS = 45 * 1000;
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

function parseNum(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function computeReversalSummary(row, insights) {
  const tech = row._reversalTech;
  if (!tech) {
    return {
      reversalScore: null,
      reversalStage: 'none',
      reversalStageZh: '—',
      reversalStopAnchor: null,
      reversalDrawdown60Pct: null,
      reversalBreakdown: null,
      reversalTags: [],
    };
  }

  // === 維度二：基本面體質與估值保護傘 (valueScore, 0~30) ===
  let valueScore = 0;
  const tags = [...(tech.tags || [])];

  const fvUpside = insights.fairValue?.fairValueUpsidePct ?? null;
  if (fvUpside !== null) {
    if (fvUpside >= 15) {
      valueScore += 10;
      tags.push(`折價 +${Math.round(fvUpside)}%`);
    } else if (fvUpside >= 8) {
      valueScore += 7;
    } else if (fvUpside >= 0) {
      valueScore += 4;
    } else if (fvUpside >= -8) {
      valueScore += 1;
    }
  }

  let moats = 0;
  if (row.pe !== null && row.pe > 0) {
    if (row.pe <= 16) moats += 6;
    else if (row.pe <= 22) moats += 4;
    else if (row.pe <= 30) moats += 2;
  }
  if (row.divYield !== null && row.divYield >= 2.0) moats += 2;
  else if (row.divYield !== null && row.divYield >= 1.0) moats += 1;
  valueScore += Math.min(8, moats);

  const health = insights.health?.healthScore ?? null;
  if (health !== null) {
    if (health >= 3.5) valueScore += 6;
    else if (health >= 2.8) valueScore += 4;
    else if (health >= 2.2) valueScore += 2;
  }
  const fScore = insights.piotroskiScore ?? null;
  if (fScore !== null) {
    if (fScore >= 7) valueScore += 4;
    else if (fScore >= 5) valueScore += 2;
  }
  if (
    (insights.revGrowth !== null && insights.revGrowth > 0) ||
    (insights.epsGrowth !== null && insights.epsGrowth > 0) ||
    (insights.roe !== null && insights.roe >= 12)
  ) {
    valueScore += 2;
  }

  const totalScore = Math.min(
    100,
    Math.max(0, Math.round(tech.flushScore + valueScore + tech.structureScore + tech.ignitionScore))
  );

  let stage = 'none';
  let stageZh = '尚未成型';
  if (totalScore >= 80) {
    stage = 'breakout';
    stageZh = '主升起漲';
  } else if (totalScore >= 65) {
    stage = 'accumulate';
    stageZh = '左側卡位';
  } else if (totalScore >= 50) {
    stage = 'watch';
    stageZh = '築底觀察';
  }

  return {
    reversalScore: totalScore,
    reversalStage: stage,
    reversalStageZh: stageZh,
    reversalStopAnchor: tech.low25Price ?? null,
    reversalDrawdown60Pct: tech.drawdown60Pct ?? null,
    reversalBreakdown: {
      flush: tech.flushScore,
      value: valueScore,
      structure: tech.structureScore,
      ignition: tech.ignitionScore,
    },
    reversalTags: tags.slice(0, 4),
  };
}

function attachInsightsToRow(row) {
  const insights = buildProInsights({
    symbol: row.symbol,
    sectorZh: row.sectorZh,
    industryZh: row.industryZh,
    nameZh: row.nameZh,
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

  const concepts = getConceptsForSymbol(row.symbol);
  const chains = getChainsForSymbol(row.symbol);
  const reversal = computeReversalSummary(row, insights);

  const { _reversalTech, ...cleanRow } = row;

  return {
    ...cleanRow,
    concepts: concepts.map((c) => c.id),
    conceptNamesZh: concepts.map((c) => c.nameZh),
    chains,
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
    fairValueModelCount: insights.fairValue?.fairValueModelCount ?? 0,
    fairValueProfileZh: insights.fairValue?.valuationProfileZh ?? null,
    fairValueIsSingleModel: Boolean(insights.fairValue?.isSingleModel),
    healthScore: insights.health?.healthScore ?? null,
    healthLabelZh: insights.health?.healthLabelZh ?? '—',
    healthBreakdown: insights.health?.breakdown ?? null,
    piotroskiScore: insights.piotroskiScore,
    ...reversal,
  };
}

async function fetchTwseLiveScreenerRows() {
  const [dayAllRes, bwibbuRes, registry] = await Promise.all([
    fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', 8000).catch(() => []),
    fetchJson('https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL', 8000).catch(() => []),
    getTwseCompanyRegistry(),
  ]);

  const dayRows = Array.isArray(dayAllRes) ? dayAllRes : [];
  const bwRows = Array.isArray(bwibbuRes) ? bwibbuRes : [];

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
    const tradeValue = parseNum(r.TradeValue) ?? price * volume;
    const nameZh = String(r.Name || code).trim();
    const bw = bwMap.get(code) || {};
    const feat = TW_CORE_FUNDAMENTALS[code];
    const classified = resolveTwClassification(code, nameZh, price, registry, feat);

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
      classified.marketCapB ?? (tradeValue > 0 ? Number(Math.max(1.5, (tradeValue / 1e8) * 1.2).toFixed(1)) : 5);

    out.push(
      attachInsightsToRow({
        symbol: `TW:${code}`,
        code,
        market: 'TW',
        nameZh,
        exchangeZh: code.startsWith('00') ? '台股 ETF' : '台灣證交所',
        sectorZh: classified.sectorZh,
        industryZh: classified.industryZh,
        industryCode: classified.industryCode,
        currency: 'TWD',
        price,
        change,
        changePercent,
        volume,
        tradeValue,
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
        nxCrossState: null,
        nxGapPct: null,
        nxBlueSlopeUp: null,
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
    nxCrossState: nx?.crossState || null,
    nxGapPct: nx?.gapPct ?? null,
    nxBlueSlopeUp: nx ? Boolean(nx.blueSlopeUp) : null,
    nxActionZh: nx?.actionZh || '—',
    supertrendBull: st ? st.direction === 1 : null,
    technicalCode: detail.technical.overall.code,
    technicalLabelZh: detail.technical.overall.labelZh,
    _reversalTech: detail.technical?.reversalTech || null,
  };
}

export async function getScreenerUniverse() {
  const cached = getCached('screener:universe');
  if (cached) return cached;

  // 1. Fetch all live TWSE rows in parallel with US screener universe (1y for full YTD/1Y/NX/Vegas)
  const [twseLiveRows, usEnriched] = await Promise.all([
    fetchTwseLiveScreenerRows(),
    runPool(US_CORE_FUNDAMENTALS, 12, async (u) => {
      const detail = await getInstrumentDetail(u.symbol, '1y');
      const chartFields = buildChartEnrichedFields(detail);
      const volume = detail.quote.volume || 0;
      const price = detail.quote.price || 0;

      return attachInsightsToRow({
        symbol: u.symbol,
        code: u.symbol.replace(/^US:/, ''),
        market: 'US',
        nameZh: u.nameZh,
        exchangeZh: u.exchangeZh,
        sectorZh: u.sectorZh,
        industryZh: u.industryZh,
        currency: 'USD',
        price,
        change: detail.quote.change,
        changePercent: detail.quote.changePercent,
        volume,
        tradeValue: price * volume,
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

  // 2. 擴大台股 1 年期技術線分析覆蓋：整合核心清單 (TW_CORE_FUNDAMENTALS + Catalog) 與當日成交額前 24 名熱門股（共約 50 檔）
  const registry = await getTwseCompanyRegistry();
  const twMap = new Map();
  for (const row of twseLiveRows) {
    twMap.set(row.symbol, row);
  }

  const enrichTargetMap = new Map();
  for (const item of INSTRUMENT_CATALOG) {
    if (item.market === 'TW' && item.category !== 'index') {
      enrichTargetMap.set(item.symbol, {
        symbol: item.symbol,
        code: item.symbol.replace(/^TW:/, ''),
        nameZh: item.nameZh,
        exchangeZh: item.exchangeZh,
        rank: 2,
      });
    }
  }
  for (const code of Object.keys(TW_CORE_FUNDAMENTALS)) {
    const sym = `TW:${code}`;
    if (!enrichTargetMap.has(sym)) {
      const live = twMap.get(sym);
      const reg = registry.get(code);
      enrichTargetMap.set(sym, {
        symbol: sym,
        code,
        nameZh: live?.nameZh || reg?.nameZh || `台股 ${code}`,
        exchangeZh: code.startsWith('00') ? '台股 ETF' : '台灣證交所',
        rank: 2,
      });
    }
  }
  const topActiveTw = [...twseLiveRows]
    .filter((r) => !r.code.startsWith('00') && !enrichTargetMap.has(r.symbol))
    .sort((a, b) => (b.tradeValue || 0) - (a.tradeValue || 0))
    .slice(0, 24);
  for (const r of topActiveTw) {
    enrichTargetMap.set(r.symbol, {
      symbol: r.symbol,
      code: r.code,
      nameZh: r.nameZh,
      exchangeZh: r.exchangeZh,
      rank: 1,
    });
  }

  const twFeaturedEnriched = await runPool([...enrichTargetMap.values()], 12, async (item) => {
    try {
      const detail = await getInstrumentDetail(item.symbol, '1y');
      const code = item.code;
      const feat = TW_CORE_FUNDAMENTALS[code];
      const classified = resolveTwClassification(code, item.nameZh, detail.quote.price, registry, feat);
      const chartFields = buildChartEnrichedFields(detail);
      const volume = detail.quote.volume || 0;

      return {
        symbol: item.symbol,
        code,
        market: 'TW',
        nameZh: item.nameZh,
        exchangeZh: item.exchangeZh,
        sectorZh: classified.sectorZh,
        industryZh: classified.industryZh,
        industryCode: classified.industryCode,
        currency: 'TWD',
        price: detail.quote.price,
        change: detail.quote.change,
        changePercent: detail.quote.changePercent,
        volume,
        tradeValue: detail.quote.price * volume,
        marketCapB: classified.marketCapB ?? feat?.marketCapB ?? null,
        pe: feat?.pe ?? null,
        pb: feat?.pb ?? null,
        divYield: feat?.divYield ?? null,
        peg: feat?.peg ?? null,
        beta: feat?.beta ?? null,
        ...chartFields,
        dataSource: detail.quote.dataSource,
        featuredRank: item.rank,
      };
    } catch {
      return null;
    }
  });

  // Merge TWSE live fundamentals (PE / PB / Yield / official tradeValue & cap) into featured TW rows and recompute Pro Insights
  for (const featRow of twFeaturedEnriched) {
    if (!featRow) continue;
    const live = twMap.get(featRow.symbol);
    twMap.set(
      featRow.symbol,
      attachInsightsToRow({
        ...featRow,
        tradeValue: live?.tradeValue || featRow.tradeValue,
        marketCapB: live?.marketCapB ?? featRow.marketCapB,
        pe: live?.pe ?? featRow.pe,
        pb: live?.pb ?? featRow.pb,
        divYield: live?.divYield ?? featRow.divYield,
      })
    );
  }

  const twSorted = [...twMap.values()]
    .sort((a, b) => {
      if (b.featuredRank !== a.featuredRank) return b.featuredRank - a.featuredRank;
      return (b.tradeValue || b.volume || 0) - (a.tradeValue || a.volume || 0);
    })
    .slice(0, 950);

  // 盤中即時覆蓋：單次批次抓取前 55 檔核心與高活躍台股的證交所 MIS 即時價量，兼顧秒回與避免證交所限流
  const liveMisTargets = twSorted.slice(0, 55).map((r) => r.code);
  const misMap = await fetchTwseMisQuotes(liveMisTargets);
  if (misMap.size > 0) {
    for (let i = 0; i < Math.min(55, twSorted.length); i++) {
      const row = twSorted[i];
      const mis = misMap.get(row.code);
      if (mis && mis.price > 0) {
        row.price = mis.price;
        row.change = mis.change;
        row.changePercent = mis.changePercent;
        if (mis.volumeShares > 0) {
          row.volume = mis.volumeShares;
          row.tradeValue = mis.price * mis.volumeShares;
        }
        row.dataSource = 'twse_live';
      }
    }
  }

  const allRows = [...twSorted, ...usEnriched];
  const sectors = [...new Set(allRows.map((r) => r.sectorZh).filter(Boolean))].sort();
  const industries = [...new Set(allRows.map((r) => r.industryZh).filter(Boolean))].sort();
  const exchanges = [...new Set(allRows.map((r) => r.exchangeZh).filter(Boolean))].sort();

  const payload = {
    updatedAt: new Date().toISOString(),
    totalCount: allRows.length,
    twCount: twSorted.length,
    usCount: usEnriched.length,
    sectors,
    industries,
    exchanges,
    rows: allRows,
  };

  return setCached('screener:universe', payload);
}
