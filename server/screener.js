import { INSTRUMENT_CATALOG } from './catalog.js';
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

// Expanded fundamental universe for major US & TW leaders (used for Screener enrichment + resilient fallback)
const US_SCREENER_UNIVERSE = [
  { symbol: 'US:NVDA', nameZh: '輝達 NVIDIA', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與 AI', marketCapB: 3480, pe: 48.2, pb: 52.4, divYield: 0.03, peg: 1.18, beta: 1.66 },
  { symbol: 'US:AAPL', nameZh: '蘋果 Apple', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '消費性電子', marketCapB: 3750, pe: 36.8, pb: 58.1, divYield: 0.41, peg: 2.35, beta: 1.24 },
  { symbol: 'US:MSFT', nameZh: '微軟 Microsoft', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '雲端與軟體', marketCapB: 3320, pe: 35.4, pb: 11.8, divYield: 0.74, peg: 2.12, beta: 0.91 },
  { symbol: 'US:AMZN', nameZh: '亞馬遜 Amazon', exchangeZh: '那斯達克', sectorZh: '非必需消費', industryZh: '電商與雲端', marketCapB: 2360, pe: 44.5, pb: 9.2, divYield: 0, peg: 1.68, beta: 1.15 },
  { symbol: 'US:GOOGL', nameZh: 'Alphabet (Google)', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '網際網路與 AI', marketCapB: 2380, pe: 24.6, pb: 7.4, divYield: 0.42, peg: 1.32, beta: 1.04 },
  { symbol: 'US:META', nameZh: 'Meta Platforms', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '社群與 AI', marketCapB: 1560, pe: 28.4, pb: 9.6, divYield: 0.32, peg: 1.24, beta: 1.22 },
  { symbol: 'US:TSLA', nameZh: '特斯拉 Tesla', exchangeZh: '那斯達克', sectorZh: '非必需消費', industryZh: '電動車與儲能', marketCapB: 1320, pe: 98.5, pb: 18.2, divYield: 0, peg: 3.4, beta: 2.28 },
  { symbol: 'US:AVGO', nameZh: '博通 Broadcom', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與網通', marketCapB: 1060, pe: 39.2, pb: 15.1, divYield: 1.05, peg: 1.48, beta: 1.18 },
  { symbol: 'US:TSM', nameZh: '台積電 ADR', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '晶圓代工', marketCapB: 1050, pe: 29.5, pb: 8.1, divYield: 1.28, peg: 1.15, beta: 1.29 },
  { symbol: 'US:BRK-B', nameZh: '波克夏海瑟威 B', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '綜合金融控股', marketCapB: 985, pe: 21.8, pb: 1.56, divYield: 0, peg: 1.85, beta: 0.86 },
  { symbol: 'US:LLY', nameZh: '禮來 Eli Lilly', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '生技製藥', marketCapB: 760, pe: 62.4, pb: 48.0, divYield: 0.72, peg: 1.38, beta: 0.44 },
  { symbol: 'US:JPM', nameZh: '摩根大通 JPMorgan', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '大型商業銀行', marketCapB: 680, pe: 13.4, pb: 2.12, divYield: 2.08, peg: 1.55, beta: 1.09 },
  { symbol: 'US:V', nameZh: 'Visa', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '支付網路', marketCapB: 615, pe: 31.2, pb: 15.4, divYield: 0.76, peg: 2.05, beta: 0.94 },
  { symbol: 'US:WMT', nameZh: '沃爾瑪 Walmart', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '量販零售', marketCapB: 740, pe: 37.8, pb: 8.6, divYield: 0.91, peg: 2.6, beta: 0.52 },
  { symbol: 'US:XOM', nameZh: '埃克森美孚 Exxon', exchangeZh: '紐約證交所', sectorZh: '能源', industryZh: '石油與天然氣', marketCapB: 485, pe: 13.9, pb: 1.82, divYield: 3.56, peg: 1.72, beta: 0.88 },
  { symbol: 'US:UNH', nameZh: '聯合健康 UnitedHealth', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '醫療保險服務', marketCapB: 470, pe: 19.6, pb: 4.95, divYield: 1.62, peg: 1.44, beta: 0.59 },
  { symbol: 'US:ORCL', nameZh: '甲骨文 Oracle', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '企業資料庫與雲端', marketCapB: 480, pe: 34.1, pb: 36.2, divYield: 0.94, peg: 1.88, beta: 1.06 },
  { symbol: 'US:COST', nameZh: '好市多 Costco', exchangeZh: '那斯達克', sectorZh: '必需消費', industryZh: '會員制量販', marketCapB: 425, pe: 54.2, pb: 17.5, divYield: 0.49, peg: 4.2, beta: 0.78 },
  { symbol: 'US:NFLX', nameZh: '網飛 Netflix', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '串流影音', marketCapB: 385, pe: 45.6, pb: 16.8, divYield: 0, peg: 1.62, beta: 1.32 },
  { symbol: 'US:AMD', nameZh: '超微 AMD', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與 AI', marketCapB: 215, pe: 31.8, pb: 3.72, divYield: 0, peg: 0.96, beta: 1.69 },
  { symbol: 'US:QCOM', nameZh: '高通 Qualcomm', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '通訊晶片', marketCapB: 178, pe: 16.8, pb: 6.75, divYield: 2.15, peg: 1.22, beta: 1.28 },
  { symbol: 'US:PLTR', nameZh: 'Palantir 帕蘭泰爾', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: 'AI 數據平台', marketCapB: 168, pe: 145.0, pb: 36.4, divYield: 0, peg: 2.85, beta: 2.55 },
  { symbol: 'US:KO', nameZh: '可口可樂 Coca-Cola', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '飲料食品', marketCapB: 272, pe: 22.8, pb: 10.4, divYield: 3.08, peg: 2.8, beta: 0.61 },
  { symbol: 'US:JNJ', nameZh: '嬌生 Johnson & Johnson', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '製藥與醫材', marketCapB: 358, pe: 15.2, pb: 4.9, divYield: 3.34, peg: 2.1, beta: 0.54 },
  { symbol: 'US:BAC', nameZh: '美國銀行 Bank of America', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '商業銀行', marketCapB: 345, pe: 13.8, pb: 1.28, divYield: 2.32, peg: 1.42, beta: 1.35 },
  { symbol: 'US:PG', nameZh: '寶僑 Procter & Gamble', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '日用消費品', marketCapB: 398, pe: 25.1, pb: 7.8, divYield: 2.38, peg: 3.1, beta: 0.43 },
  { symbol: 'US:INTC', nameZh: '英特爾 Intel', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體製造', marketCapB: 92, pe: 28.4, pb: 0.92, divYield: 0, peg: 1.9, beta: 1.05 },
  { symbol: 'US:MU', nameZh: '美光 Micron', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '記憶體半導體', marketCapB: 112, pe: 14.5, pb: 2.35, divYield: 0.46, peg: 0.68, beta: 1.32 },
  { symbol: 'US:ARM', nameZh: '安謀 ARM Holdings', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '晶片架構 IP', marketCapB: 145, pe: 78.2, pb: 24.5, divYield: 0, peg: 2.2, beta: 1.88 },
  { symbol: 'US:VZ', nameZh: '威瑞森 Verizon', exchangeZh: '紐約證交所', sectorZh: '通訊服務', industryZh: '電信服務', marketCapB: 174, pe: 9.2, pb: 1.78, divYield: 6.45, peg: 2.9, beta: 0.41 },
  { symbol: 'US:SPY', nameZh: 'SPDR 標普500 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '大盤市值型', marketCapB: 620, pe: 25.4, pb: 4.8, divYield: 1.22, peg: null, beta: 1.0 },
  { symbol: 'US:QQQ', nameZh: 'Invesco 那斯達克100 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '科技成長型', marketCapB: 315, pe: 32.1, pb: 7.6, divYield: 0.58, peg: null, beta: 1.18 },
  { symbol: 'US:SMH', nameZh: 'VanEck 半導體 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '半導體主題', marketCapB: 26, pe: 33.8, pb: 8.2, divYield: 0.44, peg: null, beta: 1.48 },
];

const TW_FEATURED_META = {
  '2330': { sectorZh: '科技', industryZh: '半導體晶圓代工', marketCapB: 28100, pe: 23.4, pb: 7.1, divYield: 1.48, peg: 0.98, beta: 1.15 },
  '2317': { sectorZh: '科技', industryZh: '電子代工與 AI 伺服器', marketCapB: 2670, pe: 16.8, pb: 1.72, divYield: 2.85, peg: 0.92, beta: 1.18 },
  '2454': { sectorZh: '科技', industryZh: 'IC 設計', marketCapB: 2250, pe: 21.5, pb: 5.8, divYield: 3.92, peg: 1.12, beta: 1.22 },
  '2308': { sectorZh: '科技', industryZh: '電源與自動化', marketCapB: 1085, pe: 29.2, pb: 5.1, divYield: 1.65, peg: 1.45, beta: 0.96 },
  '2382': { sectorZh: '科技', industryZh: 'AI 伺服器代工', marketCapB: 1135, pe: 19.8, pb: 5.4, divYield: 3.12, peg: 0.85, beta: 1.38 },
  '2881': { sectorZh: '金融', industryZh: '金控壽險', marketCapB: 1245, pe: 10.6, pb: 1.32, divYield: 3.45, peg: 0.95, beta: 0.84 },
  '2882': { sectorZh: '金融', industryZh: '金控壽險', marketCapB: 1005, pe: 10.2, pb: 1.24, divYield: 3.22, peg: 0.91, beta: 0.82 },
  '2891': { sectorZh: '金融', industryZh: '商業銀行金控', marketCapB: 750, pe: 11.4, pb: 1.65, divYield: 4.82, peg: 1.05, beta: 0.72 },
  '2886': { sectorZh: '金融', industryZh: '公股金控', marketCapB: 585, pe: 15.8, pb: 1.58, divYield: 3.85, peg: 1.35, beta: 0.58 },
  '2884': { sectorZh: '金融', industryZh: '消費金融金控', marketCapB: 455, pe: 17.2, pb: 1.78, divYield: 4.35, peg: 1.42, beta: 0.62 },
  '2603': { sectorZh: '航運', industryZh: '貨櫃航運', marketCapB: 482, pe: 4.6, pb: 0.96, divYield: 8.95, peg: 0.55, beta: 1.34 },
  '2609': { sectorZh: '航運', industryZh: '貨櫃航運', marketCapB: 265, pe: 5.4, pb: 0.82, divYield: 7.4, peg: 0.62, beta: 1.29 },
  '2303': { sectorZh: '科技', industryZh: '成熟製程晶圓代工', marketCapB: 588, pe: 11.6, pb: 1.56, divYield: 6.45, peg: 1.28, beta: 0.94 },
  '3231': { sectorZh: '科技', industryZh: 'AI 伺服器與筆電', marketCapB: 325, pe: 17.9, pb: 2.65, divYield: 2.42, peg: 0.78, beta: 1.45 },
  '3711': { sectorZh: '科技', industryZh: '半導體封測', marketCapB: 710, pe: 20.4, pb: 2.35, divYield: 3.25, peg: 1.18, beta: 1.12 },
  '2412': { sectorZh: '通訊服務', industryZh: '電信龍頭', marketCapB: 965, pe: 25.4, pb: 2.58, divYield: 3.88, peg: 3.2, beta: 0.25 },
  '1216': { sectorZh: '必需消費', industryZh: '食品零售龍頭', marketCapB: 472, pe: 21.8, pb: 3.45, divYield: 3.65, peg: 1.95, beta: 0.45 },
  '2357': { sectorZh: '科技', industryZh: '主機板與 AI PC', marketCapB: 458, pe: 14.2, pb: 1.82, divYield: 4.15, peg: 0.89, beta: 1.08 },
  '3008': { sectorZh: '科技', industryZh: '光學鏡頭', marketCapB: 345, pe: 15.1, pb: 2.04, divYield: 3.28, peg: 1.02, beta: 0.98 },
  '2379': { sectorZh: '科技', industryZh: '網通 IC 設計', marketCapB: 278, pe: 18.6, pb: 5.95, divYield: 4.12, peg: 1.08, beta: 1.05 },
  '3034': { sectorZh: '科技', industryZh: '驅動 IC 設計', marketCapB: 312, pe: 14.8, pb: 4.42, divYield: 5.85, peg: 1.15, beta: 1.11 },
  '2327': { sectorZh: '科技', industryZh: '被動元件', marketCapB: 280, pe: 13.6, pb: 1.92, divYield: 3.72, peg: 0.94, beta: 1.16 },
  '0050': { sectorZh: 'ETF 指數', industryZh: '台股市值型 ETF', marketCapB: 430, pe: 19.2, pb: 2.6, divYield: 2.65, peg: null, beta: 1.0 },
  '0056': { sectorZh: 'ETF 指數', industryZh: '高股息 ETF', marketCapB: 365, pe: 13.5, pb: 1.75, divYield: 8.6, peg: null, beta: 0.85 },
  '00878': { sectorZh: 'ETF 指數', industryZh: '永續高股息 ETF', marketCapB: 385, pe: 13.8, pb: 1.68, divYield: 8.4, peg: null, beta: 0.78 },
  '00919': { sectorZh: 'ETF 指數', industryZh: '精選高息 ETF', marketCapB: 310, pe: 12.1, pb: 1.55, divYield: 10.2, peg: null, beta: 0.88 },
};

function inferTwSector(code, nameZh) {
  if (TW_FEATURED_META[code]) return TW_FEATURED_META[code];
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
    const feat = TW_FEATURED_META[code];
    const inferred = inferTwSector(code, nameZh);

    // Quick technical rating proxy for non-charted TWSE rows based on intraday momentum & range
    const open = parseNum(r.OpeningPrice) ?? price;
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
    // Estimate rough marketCapB (in TWD Billion) if not in featured table using tradeValue rank
    const marketCapB = feat?.marketCapB ?? (tradeValue > 0 ? Number(Math.max(2, (tradeValue / 1e8) * 12).toFixed(1)) : null);

    out.push({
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
      return1m: null,
      return3m: null,
      distFrom52wHighPct: null,
      rsi14: rsiProxy,
      tdType: 'none',
      tdCount: 0,
      tdTagZh: '—',
      bollPercentB: null,
      bollPositionZh: '—',
      technicalCode: techCode,
      technicalLabelZh: techLabelZh,
      dataSource: 'twse',
      featuredRank: feat ? 1 : 0,
    });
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

function extractRsi(technical) {
  const row = technical?.oscillators?.find((o) => o.nameZh.includes('RSI'));
  return row ? row.value : null;
}

export async function getScreenerUniverse() {
  const cached = getCached('screener:universe');
  if (cached) return cached;

  // 1. Fetch all live TWSE rows in parallel with US screener universe charts
  const [twseLiveRows, usEnriched] = await Promise.all([
    fetchTwseLiveScreenerRows(),
    runPool(US_SCREENER_UNIVERSE, 8, async (u) => {
      const detail = await getInstrumentDetail(u.symbol, '6m');
      const candles = detail.candles || [];
      const high52 =
        detail.quote.fiftyTwoWeekHigh ||
        (candles.length ? Math.max(...candles.map((c) => c.high)) : detail.quote.price);
      const distFrom52wHighPct =
        high52 > 0 ? Number((((detail.quote.price - high52) / high52) * 100).toFixed(2)) : null;
      const td = detail.technical?.tdSequential?.summary;
      const boll = detail.technical?.bollinger?.summary;

      return {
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
        return1m: calcReturnPct(candles, 21),
        return3m: calcReturnPct(candles, 63),
        distFrom52wHighPct,
        rsi14: extractRsi(detail.technical),
        tdType: td?.currentType || 'none',
        tdCount: td?.currentCount || 0,
        tdTagZh: td?.shortTagZh || '—',
        bollPercentB: boll ? Number((boll.percentB * 100).toFixed(1)) : null,
        bollPositionZh: boll?.actionZh || '—',
        technicalCode: detail.technical.overall.code,
        technicalLabelZh: detail.technical.overall.labelZh,
        dataSource: detail.quote.dataSource,
        featuredRank: 1,
      };
    }),
  ]);

  // 2. Enrich featured TW catalog stocks with real 1M/3M return, RSI, TD9, Bollinger & technical rating
  const twCatalog = INSTRUMENT_CATALOG.filter((i) => i.market === 'TW' && i.category !== 'index');
  const twFeaturedEnriched = await runPool(twCatalog, 6, async (item) => {
    const detail = await getInstrumentDetail(item.symbol, '6m');
    const code = item.symbol.replace(/^TW:/, '');
    const feat = TW_FEATURED_META[code] || inferTwSector(code, item.nameZh);
    const candles = detail.candles || [];
    const high52 =
      detail.quote.fiftyTwoWeekHigh ||
      (candles.length ? Math.max(...candles.map((c) => c.high)) : detail.quote.price);
    const distFrom52wHighPct =
      high52 > 0 ? Number((((detail.quote.price - high52) / high52) * 100).toFixed(2)) : null;
    const td = detail.technical?.tdSequential?.summary;
    const boll = detail.technical?.bollinger?.summary;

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
      return1m: calcReturnPct(candles, 21),
      return3m: calcReturnPct(candles, 63),
      distFrom52wHighPct,
      rsi14: extractRsi(detail.technical),
      tdType: td?.currentType || 'none',
      tdCount: td?.currentCount || 0,
      tdTagZh: td?.shortTagZh || '—',
      bollPercentB: boll ? Number((boll.percentB * 100).toFixed(1)) : null,
      bollPositionZh: boll?.actionZh || '—',
      technicalCode: detail.technical.overall.code,
      technicalLabelZh: detail.technical.overall.labelZh,
      dataSource: detail.quote.dataSource,
      featuredRank: 2,
    };
  });

  // Merge TWSE live fundamentals (PE / PB / Yield) into featured TW rows + append remaining TWSE stocks
  const twMap = new Map();
  for (const row of twseLiveRows) {
    twMap.set(row.symbol, row);
  }
  for (const featRow of twFeaturedEnriched) {
    const live = twMap.get(featRow.symbol);
    twMap.set(featRow.symbol, {
      ...featRow,
      pe: live?.pe ?? featRow.pe,
      pb: live?.pb ?? featRow.pb,
      divYield: live?.divYield ?? featRow.divYield,
    });
  }

  // Sort TW rows: featured leaders first, then by trade volume descending, keeping up to 350 liquid TW stocks + all US
  const twSorted = [...twMap.values()]
    .sort((a, b) => {
      if (b.featuredRank !== a.featuredRank) return b.featuredRank - a.featuredRank;
      return (b.volume || 0) - (a.volume || 0);
    })
    .slice(0, 350);

  const allRows = [...twSorted, ...usEnriched];
  const sectors = [...new Set(allRows.map((r) => r.sectorZh).filter(Boolean))].sort();

  const payload = {
    updatedAt: new Date().toISOString(),
    totalCount: allRows.length,
    twCount: twSorted.length,
    usCount: usEnriched.length,
    sectors,
    rows: allRows,
  };

  return setCached('screener:universe', payload);
}
