/**
 * Moomoo 風格板塊、概念與產業鏈彙總後端引擎
 * 彙總台股（證交所 33 官方產業）與美股（GICS 11 大板塊 × 細分行業）即時報價，
 * 計算市值加權漲跌幅、多週期報酬、漲跌家數比、成交額、領漲龍頭與產業鏈上中下游表現。
 */

import { getScreenerUniverse } from './screener.js';
import { CONCEPT_BOARDS, INDUSTRIAL_CHAINS } from './taxonomy.js';

const SECTORS_TTL_MS = 2 * 60 * 1000;
const USD_TWD_DEFAULT = 32.45;
let sectorsCache = { value: null, expiresAt: 0 };

function round(v, digits = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function toCompactStock(row, usdTwdRate) {
  const isTw = row.market === 'TW';
  const marketCapB = row.marketCapB ?? 5;
  const marketCapUsdB = isTw ? marketCapB / usdTwdRate : marketCapB;
  const tradeValNative = row.tradeValue ?? (row.price || 0) * (row.volume || 0);
  const turnoverUsdM = isTw ? tradeValNative / usdTwdRate / 1e6 : tradeValNative / 1e6;

  return {
    symbol: row.symbol,
    code: row.code,
    market: row.market,
    nameZh: row.nameZh,
    sectorZh: row.sectorZh,
    industryZh: row.industryZh,
    currency: row.currency,
    price: row.price,
    change: row.change,
    changePercent: row.changePercent ?? 0,
    return1w: row.return1w ?? null,
    return1m: row.return1m ?? null,
    return3m: row.return3m ?? null,
    returnYtd: row.returnYtd ?? null,
    volume: row.volume ?? 0,
    marketCapB: round(marketCapB, 1) ?? 1,
    marketCapUsdB: round(Math.max(0.05, marketCapUsdB), 2) ?? 0.1,
    turnoverUsdM: round(Math.max(0, turnoverUsdM), 2) ?? 0,
    pe: row.pe ?? null,
    pb: row.pb ?? null,
    divYield: row.divYield ?? null,
    fairValueUpsidePct: row.fairValueUpsidePct ?? null,
    healthScore: row.healthScore ?? null,
    nxActionZh: row.nxActionZh ?? '—',
    technicalCode: row.technicalCode ?? 'neutral',
    technicalLabelZh: row.technicalLabelZh ?? '中立',
  };
}

function weightedMetric(stocks, getter, fallbackValue = 0) {
  let num = 0;
  let den = 0;
  for (const s of stocks) {
    const val = getter(s);
    if (val === null || val === undefined || !Number.isFinite(val)) continue;
    const w = Math.max(0.1, s.marketCapUsdB || 0.1);
    num += val * w;
    den += w;
  }
  if (den <= 0) return fallbackValue;
  return round(num / den, 2);
}

function aggregateBoard({ id, nameZh, parentSectorZh, market, tagZh, descriptionZh, stocks }) {
  const sortedByCap = [...stocks].sort((a, b) => b.marketCapUsdB - a.marketCapUsdB);
  const sortedByChg = [...stocks].sort((a, b) => b.changePercent - a.changePercent);

  let advancers = 0;
  let unchanged = 0;
  let decliners = 0;
  let totalMarketCapUsdB = 0;
  let totalTurnoverUsdM = 0;

  for (const s of stocks) {
    if (s.changePercent > 0.01) advancers += 1;
    else if (s.changePercent < -0.01) decliners += 1;
    else unchanged += 1;
    totalMarketCapUsdB += s.marketCapUsdB || 0;
    totalTurnoverUsdM += s.turnoverUsdM || 0;
  }

  const change1d = weightedMetric(stocks, (s) => s.changePercent, 0) ?? 0;
  const change5d = weightedMetric(stocks, (s) => s.return1w, change1d);
  const change20d = weightedMetric(stocks, (s) => s.return1m, change1d);
  const change60d = weightedMetric(stocks, (s) => s.return3m, change1d);
  const changeYtd = weightedMetric(stocks, (s) => s.returnYtd, change1d);

  const leaders = sortedByChg.slice(0, 3).map((s) => ({
    symbol: s.symbol,
    code: s.code,
    nameZh: s.nameZh,
    market: s.market,
    price: s.price,
    changePercent: s.changePercent,
  }));

  const laggards = [...sortedByChg]
    .reverse()
    .slice(0, 2)
    .map((s) => ({
      symbol: s.symbol,
      code: s.code,
      nameZh: s.nameZh,
      market: s.market,
      price: s.price,
      changePercent: s.changePercent,
    }));

  return {
    id,
    nameZh,
    parentSectorZh: parentSectorZh || nameZh,
    market,
    tagZh: tagZh || null,
    descriptionZh: descriptionZh || null,
    stockCount: stocks.length,
    advancers,
    unchanged,
    decliners,
    advanceRatio: stocks.length > 0 ? round((advancers / stocks.length) * 100, 1) : 0,
    change1d,
    change5d,
    change20d,
    change60d,
    changeYtd,
    totalMarketCapUsdB: round(totalMarketCapUsdB, 1) ?? 0,
    totalTurnoverUsdM: round(totalTurnoverUsdM, 1) ?? 0,
    leaders,
    laggards,
    symbols: sortedByCap.map((s) => s.symbol),
  };
}

export async function getSectorsOverview() {
  if (sectorsCache.value && Date.now() < sectorsCache.expiresAt) {
    return sectorsCache.value;
  }

  const universe = await getScreenerUniverse();
  const usdTwdRate = USD_TWD_DEFAULT;
  const compactStocks = universe.rows.map((r) => toCompactStock(r, usdTwdRate));
  const stockBySymbol = Object.fromEntries(compactStocks.map((s) => [s.symbol, s]));

  // 1. 11+ 大統一主板塊（ALL / TW / US 皆可依此做頂層對照）
  const sectorGroups = new Map();
  for (const s of compactStocks) {
    const key = s.sectorZh || '其他';
    if (!sectorGroups.has(key)) sectorGroups.set(key, []);
    sectorGroups.get(key).push(s);
  }
  const sectors = [...sectorGroups.entries()]
    .map(([sectorZh, list]) =>
      aggregateBoard({
        id: `sector:${sectorZh}`,
        nameZh: sectorZh,
        parentSectorZh: sectorZh,
        market: 'ALL',
        stocks: list,
      })
    )
    .sort((a, b) => b.totalMarketCapUsdB - a.totalMarketCapUsdB);

  // 2. 細分行業板塊（依市場獨立彙總：台股 33 官方證交所產業 + 美股 GICS 細分行業）
  const industryGroups = new Map();
  for (const s of compactStocks) {
    const indName = s.industryZh || s.sectorZh || '其他';
    const key = `${s.market}:${indName}`;
    if (!industryGroups.has(key)) {
      industryGroups.set(key, {
        id: key,
        nameZh: indName,
        parentSectorZh: s.sectorZh,
        market: s.market,
        stocks: [],
      });
    }
    industryGroups.get(key).stocks.push(s);
  }
  const industries = [...industryGroups.values()]
    .map((g) => aggregateBoard(g))
    .sort((a, b) => b.totalMarketCapUsdB - a.totalMarketCapUsdB);

  // 3. 12 大熱門概念板塊（跨台美股）
  const concepts = CONCEPT_BOARDS.map((cb) => {
    const matched = cb.symbols.map((sym) => stockBySymbol[sym]).filter(Boolean);
    const hasTw = matched.some((s) => s.market === 'TW');
    const hasUs = matched.some((s) => s.market === 'US');
    const market = hasTw && hasUs ? 'ALL' : hasTw ? 'TW' : 'US';
    return aggregateBoard({
      id: cb.id,
      nameZh: cb.nameZh,
      parentSectorZh: cb.tagZh,
      market,
      tagZh: cb.tagZh,
      descriptionZh: cb.descriptionZh,
      stocks: matched,
    });
  })
    .filter((b) => b.stockCount > 0)
    .sort((a, b) => b.change1d - a.change1d);

  // 4. 4 大產業鏈圖譜（上／中／下游）
  const chains = INDUSTRIAL_CHAINS.map((chain) => {
    const stages = chain.stages.map((st) => {
      const list = st.symbols.map((sym) => stockBySymbol[sym]).filter(Boolean);
      const board = aggregateBoard({
        id: `${chain.id}:${st.key}`,
        nameZh: st.labelZh,
        parentSectorZh: chain.nameZh,
        market: 'ALL',
        descriptionZh: st.descriptionZh,
        stocks: list,
      });
      return {
        key: st.key,
        labelZh: st.labelZh,
        descriptionZh: st.descriptionZh,
        stockCount: board.stockCount,
        advancers: board.advancers,
        unchanged: board.unchanged,
        decliners: board.decliners,
        change1d: board.change1d,
        change5d: board.change5d,
        change20d: board.change20d,
        totalMarketCapUsdB: board.totalMarketCapUsdB,
        symbols: board.symbols,
      };
    });

    const allChainSyms = [...new Set(stages.flatMap((st) => st.symbols))];
    const allChainStocks = allChainSyms.map((sym) => stockBySymbol[sym]).filter(Boolean);
    const overall = aggregateBoard({
      id: chain.id,
      nameZh: chain.nameZh,
      parentSectorZh: '產業鏈',
      market: 'ALL',
      stocks: allChainStocks,
    });

    return {
      id: chain.id,
      nameZh: chain.nameZh,
      subtitleZh: chain.subtitleZh,
      stockCount: overall.stockCount,
      change1d: overall.change1d,
      advancers: overall.advancers,
      decliners: overall.decliners,
      stages,
    };
  });

  const payload = {
    updatedAt: universe.updatedAt,
    usdTwdRate,
    totalStocks: compactStocks.length,
    twCount: universe.twCount,
    usCount: universe.usCount,
    twIndustryCount: industries.filter((i) => i.market === 'TW').length,
    usIndustryCount: industries.filter((i) => i.market === 'US').length,
    sectors,
    industries,
    concepts,
    chains,
    stockMap: stockBySymbol,
  };

  sectorsCache = { value: payload, expiresAt: Date.now() + SECTORS_TTL_MS };
  return payload;
}
