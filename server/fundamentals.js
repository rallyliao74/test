/**
 * 核心基本面資料集與 InvestingPro 風格專業評分引擎：
 * - 多模型公允價值估算區間 (Fair Value Range & Upside %)
 * - 財務健康 5 維度評分 (1.0 - 5.0：獲利、估值、成長、現金流/償債、動能)
 * - Piotroski F-Score (0 - 9)
 */

function round(val, digits = 2) {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// 美股 33 檔核心權值與 ETF 基本面參考指標（含估值、獲利、成長、償債與配息紀錄）
export const US_CORE_FUNDAMENTALS = [
  { symbol: 'US:NVDA', nameZh: '輝達 NVIDIA', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與 AI', marketCapB: 3480, pe: 48.2, pb: 52.4, divYield: 0.03, peg: 1.18, beta: 1.66, ps: 28.4, evEbitda: 41.5, grossMargin: 75.2, operatingMargin: 62.4, netMargin: 55.8, roe: 118.5, roa: 58.2, revGrowth: 94.2, epsGrowth: 105.4, debtToEquity: 17.2, currentRatio: 4.15, payoutRatio: 1.5, divStreakYears: 12 },
  { symbol: 'US:AAPL', nameZh: '蘋果 Apple', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '消費性電子', marketCapB: 3750, pe: 36.8, pb: 58.1, divYield: 0.41, peg: 2.35, beta: 1.24, ps: 9.4, evEbitda: 27.2, grossMargin: 46.2, operatingMargin: 31.5, netMargin: 25.4, roe: 152.0, roa: 27.8, revGrowth: 6.1, epsGrowth: 10.2, debtToEquity: 145.0, currentRatio: 0.98, payoutRatio: 15.2, divStreakYears: 13 },
  { symbol: 'US:MSFT', nameZh: '微軟 Microsoft', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '雲端與軟體', marketCapB: 3320, pe: 35.4, pb: 11.8, divYield: 0.74, peg: 2.12, beta: 0.91, ps: 13.1, evEbitda: 24.8, grossMargin: 69.8, operatingMargin: 44.6, netMargin: 35.8, roe: 36.4, roa: 18.2, revGrowth: 15.7, epsGrowth: 16.5, debtToEquity: 33.4, currentRatio: 1.32, payoutRatio: 25.4, divStreakYears: 20 },
  { symbol: 'US:AMZN', nameZh: '亞馬遜 Amazon', exchangeZh: '那斯達克', sectorZh: '非必需消費', industryZh: '電商與雲端', marketCapB: 2360, pe: 44.5, pb: 9.2, divYield: 0, peg: 1.68, beta: 1.15, ps: 3.7, evEbitda: 18.6, grossMargin: 48.4, operatingMargin: 10.8, netMargin: 8.2, roe: 22.8, roa: 9.4, revGrowth: 11.9, epsGrowth: 38.4, debtToEquity: 58.5, currentRatio: 1.09, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:GOOGL', nameZh: 'Alphabet (Google)', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '網際網路與 AI', marketCapB: 2380, pe: 24.6, pb: 7.4, divYield: 0.42, peg: 1.32, beta: 1.04, ps: 6.9, evEbitda: 17.8, grossMargin: 58.1, operatingMargin: 32.1, netMargin: 27.6, roe: 31.8, roa: 21.4, revGrowth: 14.4, epsGrowth: 28.5, debtToEquity: 9.2, currentRatio: 2.08, payoutRatio: 10.2, divStreakYears: 1 },
  { symbol: 'US:META', nameZh: 'Meta Platforms', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '社群與 AI', marketCapB: 1560, pe: 28.4, pb: 9.6, divYield: 0.32, peg: 1.24, beta: 1.22, ps: 9.8, evEbitda: 19.2, grossMargin: 81.5, operatingMargin: 41.2, netMargin: 35.6, roe: 36.2, roa: 22.8, revGrowth: 21.4, epsGrowth: 34.2, debtToEquity: 24.5, currentRatio: 2.75, payoutRatio: 9.4, divStreakYears: 1 },
  { symbol: 'US:TSLA', nameZh: '特斯拉 Tesla', exchangeZh: '那斯達克', sectorZh: '非必需消費', industryZh: '電動車與儲能', marketCapB: 1320, pe: 98.5, pb: 18.2, divYield: 0, peg: 3.4, beta: 2.28, ps: 13.5, evEbitda: 68.4, grossMargin: 18.2, operatingMargin: 8.6, netMargin: 13.1, roe: 19.4, roa: 11.2, revGrowth: 4.5, epsGrowth: -8.2, debtToEquity: 18.4, currentRatio: 1.84, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:AVGO', nameZh: '博通 Broadcom', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與網通', marketCapB: 1060, pe: 39.2, pb: 15.1, divYield: 1.05, peg: 1.48, beta: 1.18, ps: 20.5, evEbitda: 31.8, grossMargin: 63.4, operatingMargin: 34.8, netMargin: 28.2, roe: 34.5, roa: 10.6, revGrowth: 44.2, epsGrowth: 26.8, debtToEquity: 102.5, currentRatio: 1.15, payoutRatio: 44.0, divStreakYears: 14 },
  { symbol: 'US:TSM', nameZh: '台積電 ADR', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '晶圓代工', marketCapB: 1050, pe: 29.5, pb: 8.1, divYield: 1.28, peg: 1.15, beta: 1.29, ps: 11.8, evEbitda: 17.5, grossMargin: 56.8, operatingMargin: 45.2, netMargin: 39.4, roe: 28.6, roa: 17.8, revGrowth: 31.2, epsGrowth: 36.5, debtToEquity: 25.6, currentRatio: 2.48, payoutRatio: 37.5, divStreakYears: 20 },
  { symbol: 'US:BRK-B', nameZh: '波克夏海瑟威 B', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '綜合金融控股', marketCapB: 985, pe: 21.8, pb: 1.56, divYield: 0, peg: 1.85, beta: 0.86, ps: 2.6, evEbitda: 14.2, grossMargin: 26.5, operatingMargin: 19.4, netMargin: 24.2, roe: 14.8, roa: 6.8, revGrowth: 8.4, epsGrowth: 12.1, debtToEquity: 20.4, currentRatio: 2.1, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:LLY', nameZh: '禮來 Eli Lilly', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '生技製藥', marketCapB: 760, pe: 62.4, pb: 48.0, divYield: 0.72, peg: 1.38, beta: 0.44, ps: 18.2, evEbitda: 46.5, grossMargin: 81.2, operatingMargin: 36.8, netMargin: 23.4, roe: 68.5, roa: 14.5, revGrowth: 36.2, epsGrowth: 54.0, debtToEquity: 185.0, currentRatio: 1.24, payoutRatio: 48.2, divStreakYears: 10 },
  { symbol: 'US:JPM', nameZh: '摩根大通 JPMorgan', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '大型商業銀行', marketCapB: 680, pe: 13.4, pb: 2.12, divYield: 2.08, peg: 1.55, beta: 1.09, ps: 3.9, evEbitda: 9.8, grossMargin: 64.0, operatingMargin: 41.5, netMargin: 32.8, roe: 17.2, roa: 1.4, revGrowth: 9.8, epsGrowth: 11.4, debtToEquity: 118.0, currentRatio: 1.12, payoutRatio: 27.6, divStreakYears: 14 },
  { symbol: 'US:V', nameZh: 'Visa', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '支付網路', marketCapB: 615, pe: 31.2, pb: 15.4, divYield: 0.76, peg: 2.05, beta: 0.94, ps: 16.8, evEbitda: 24.2, grossMargin: 97.6, operatingMargin: 66.8, netMargin: 54.6, roe: 51.2, roa: 21.6, revGrowth: 10.6, epsGrowth: 14.8, debtToEquity: 54.2, currentRatio: 1.36, payoutRatio: 21.8, divStreakYears: 16 },
  { symbol: 'US:WMT', nameZh: '沃爾瑪 Walmart', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '量販零售', marketCapB: 740, pe: 37.8, pb: 8.6, divYield: 0.91, peg: 2.6, beta: 0.52, ps: 1.1, evEbitda: 18.9, grossMargin: 24.8, operatingMargin: 4.3, netMargin: 2.9, roe: 21.5, roa: 7.4, revGrowth: 5.4, epsGrowth: 11.8, debtToEquity: 74.5, currentRatio: 0.84, payoutRatio: 34.5, divStreakYears: 51 },
  { symbol: 'US:XOM', nameZh: '埃克森美孚 Exxon', exchangeZh: '紐約證交所', sectorZh: '能源與公用', industryZh: '石油與天然氣', marketCapB: 485, pe: 13.9, pb: 1.82, divYield: 3.56, peg: 1.72, beta: 0.88, ps: 1.4, evEbitda: 7.4, grossMargin: 31.4, operatingMargin: 13.8, netMargin: 9.8, roe: 14.2, roa: 8.4, revGrowth: 2.1, epsGrowth: 4.5, debtToEquity: 16.5, currentRatio: 1.45, payoutRatio: 46.8, divStreakYears: 42 },
  { symbol: 'US:UNH', nameZh: '聯合健康 UnitedHealth', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '醫療保險服務', marketCapB: 470, pe: 19.6, pb: 4.95, divYield: 1.62, peg: 1.44, beta: 0.59, ps: 1.2, evEbitda: 13.6, grossMargin: 23.2, operatingMargin: 8.4, netMargin: 5.8, roe: 24.4, roa: 8.2, revGrowth: 8.6, epsGrowth: 11.2, debtToEquity: 78.0, currentRatio: 0.88, payoutRatio: 32.4, divStreakYears: 15 },
  { symbol: 'US:ORCL', nameZh: '甲骨文 Oracle', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '企業資料庫與雲端', marketCapB: 480, pe: 34.1, pb: 36.2, divYield: 0.94, peg: 1.88, beta: 1.06, ps: 8.7, evEbitda: 23.4, grossMargin: 71.2, operatingMargin: 31.6, netMargin: 20.8, roe: 92.4, roa: 8.1, revGrowth: 8.9, epsGrowth: 14.2, debtToEquity: 410.0, currentRatio: 0.78, payoutRatio: 39.2, divStreakYears: 11 },
  { symbol: 'US:COST', nameZh: '好市多 Costco', exchangeZh: '那斯達克', sectorZh: '必需消費', industryZh: '會員制量販', marketCapB: 425, pe: 54.2, pb: 17.5, divYield: 0.49, peg: 4.2, beta: 0.78, ps: 1.65, evEbitda: 35.8, grossMargin: 12.6, operatingMargin: 3.7, netMargin: 2.9, roe: 31.2, roa: 10.6, revGrowth: 7.4, epsGrowth: 12.5, debtToEquity: 32.8, currentRatio: 1.02, payoutRatio: 27.4, divStreakYears: 20 },
  { symbol: 'US:NFLX', nameZh: '網飛 Netflix', exchangeZh: '那斯達克', sectorZh: '通訊服務', industryZh: '串流影音', marketCapB: 385, pe: 45.6, pb: 16.8, divYield: 0, peg: 1.62, beta: 1.32, ps: 10.1, evEbitda: 34.5, grossMargin: 45.8, operatingMargin: 26.8, netMargin: 21.4, roe: 37.6, roa: 15.8, revGrowth: 15.4, epsGrowth: 42.5, debtToEquity: 64.5, currentRatio: 1.18, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:AMD', nameZh: '超微 AMD', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體與 AI', marketCapB: 215, pe: 31.8, pb: 3.72, divYield: 0, peg: 0.96, beta: 1.69, ps: 8.4, evEbitda: 29.4, grossMargin: 52.8, operatingMargin: 22.4, netMargin: 18.2, roe: 14.6, roa: 8.8, revGrowth: 18.2, epsGrowth: 32.4, debtToEquity: 4.2, currentRatio: 2.62, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:QCOM', nameZh: '高通 Qualcomm', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '通訊晶片', marketCapB: 178, pe: 16.8, pb: 6.75, divYield: 2.15, peg: 1.22, beta: 1.28, ps: 4.5, evEbitda: 13.8, grossMargin: 56.2, operatingMargin: 28.4, netMargin: 25.8, roe: 41.2, roa: 18.6, revGrowth: 12.6, epsGrowth: 19.4, debtToEquity: 56.4, currentRatio: 2.38, payoutRatio: 36.2, divStreakYears: 21 },
  { symbol: 'US:PLTR', nameZh: 'Palantir 帕蘭泰爾', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: 'AI 數據平台', marketCapB: 168, pe: 145.0, pb: 36.4, divYield: 0, peg: 2.85, beta: 2.55, ps: 58.2, evEbitda: 128.0, grossMargin: 81.4, operatingMargin: 16.5, netMargin: 18.8, roe: 14.2, roa: 9.6, revGrowth: 28.6, epsGrowth: 64.0, debtToEquity: 5.6, currentRatio: 5.82, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:KO', nameZh: '可口可樂 Coca-Cola', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '飲料食品', marketCapB: 272, pe: 22.8, pb: 10.4, divYield: 3.08, peg: 2.8, beta: 0.61, ps: 5.9, evEbitda: 19.4, grossMargin: 60.8, operatingMargin: 29.4, netMargin: 22.6, roe: 41.8, roa: 10.8, revGrowth: 3.8, epsGrowth: 6.2, debtToEquity: 158.0, currentRatio: 1.15, payoutRatio: 74.2, divStreakYears: 62 },
  { symbol: 'US:JNJ', nameZh: '嬌生 Johnson & Johnson', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '製藥與醫材', marketCapB: 358, pe: 15.2, pb: 4.9, divYield: 3.34, peg: 2.1, beta: 0.54, ps: 4.1, evEbitda: 12.8, grossMargin: 69.2, operatingMargin: 25.8, netMargin: 18.4, roe: 24.6, roa: 9.8, revGrowth: 4.6, epsGrowth: 6.8, debtToEquity: 51.2, currentRatio: 1.18, payoutRatio: 48.5, divStreakYears: 62 },
  { symbol: 'US:BAC', nameZh: '美國銀行 Bank of America', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '商業銀行', marketCapB: 345, pe: 13.8, pb: 1.28, divYield: 2.32, peg: 1.42, beta: 1.35, ps: 3.4, evEbitda: 10.2, grossMargin: 58.0, operatingMargin: 31.4, netMargin: 26.2, roe: 10.2, roa: 0.85, revGrowth: 4.2, epsGrowth: 8.6, debtToEquity: 112.0, currentRatio: 1.05, payoutRatio: 31.2, divStreakYears: 11 },
  { symbol: 'US:PG', nameZh: '寶僑 Procter & Gamble', exchangeZh: '紐約證交所', sectorZh: '必需消費', industryZh: '日用消費品', marketCapB: 398, pe: 25.1, pb: 7.8, divYield: 2.38, peg: 3.1, beta: 0.43, ps: 4.7, evEbitda: 18.2, grossMargin: 51.6, operatingMargin: 24.4, netMargin: 18.6, roe: 31.8, roa: 12.6, revGrowth: 2.8, epsGrowth: 6.5, debtToEquity: 68.5, currentRatio: 0.78, payoutRatio: 61.5, divStreakYears: 68 },
  { symbol: 'US:INTC', nameZh: '英特爾 Intel', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體製造', marketCapB: 92, pe: 28.4, pb: 0.92, divYield: 0, peg: 1.9, beta: 1.05, ps: 1.7, evEbitda: 14.5, grossMargin: 36.2, operatingMargin: -3.2, netMargin: -4.5, roe: -2.8, roa: -1.4, revGrowth: -6.2, epsGrowth: -18.5, debtToEquity: 48.2, currentRatio: 1.42, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:MU', nameZh: '美光 Micron', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '記憶體半導體', marketCapB: 112, pe: 14.5, pb: 2.35, divYield: 0.46, peg: 0.68, beta: 1.32, ps: 3.8, evEbitda: 9.6, grossMargin: 34.8, operatingMargin: 18.6, netMargin: 14.2, roe: 16.4, roa: 8.2, revGrowth: 62.4, epsGrowth: 88.0, debtToEquity: 30.4, currentRatio: 2.68, payoutRatio: 12.5, divStreakYears: 4 },
  { symbol: 'US:ARM', nameZh: '安謀 ARM Holdings', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '晶片架構 IP', marketCapB: 145, pe: 78.2, pb: 24.5, divYield: 0, peg: 2.2, beta: 1.88, ps: 39.5, evEbitda: 82.0, grossMargin: 96.2, operatingMargin: 24.5, netMargin: 21.8, roe: 15.8, roa: 9.4, revGrowth: 22.8, epsGrowth: 35.4, debtToEquity: 4.5, currentRatio: 4.45, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:VZ', nameZh: '威瑞森 Verizon', exchangeZh: '紐約證交所', sectorZh: '通訊服務', industryZh: '電信服務', marketCapB: 174, pe: 9.2, pb: 1.78, divYield: 6.45, peg: 2.9, beta: 0.41, ps: 1.3, evEbitda: 6.9, grossMargin: 59.8, operatingMargin: 22.4, netMargin: 11.6, roe: 18.6, roa: 4.2, revGrowth: 1.4, epsGrowth: 2.1, debtToEquity: 162.0, currentRatio: 0.72, payoutRatio: 58.6, divStreakYears: 20 },
  // 軟體、資安、半導體設備與網通（補齊科技細分）
  { symbol: 'US:ASML', nameZh: '艾司摩爾 ASML', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體設備', marketCapB: 285, pe: 34.5, pb: 17.8, divYield: 0.92, peg: 1.55, beta: 1.24, ps: 9.6, evEbitda: 26.8, grossMargin: 51.4, operatingMargin: 31.8, netMargin: 27.2, roe: 48.6, roa: 18.4, revGrowth: 12.4, epsGrowth: 18.6, debtToEquity: 32.5, currentRatio: 1.54, payoutRatio: 32.8, divStreakYears: 8 },
  { symbol: 'US:AMAT', nameZh: '應用材料 Applied Materials', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體設備', marketCapB: 148, pe: 20.4, pb: 7.8, divYield: 0.88, peg: 1.42, beta: 1.52, ps: 5.4, evEbitda: 17.2, grossMargin: 47.6, operatingMargin: 29.2, netMargin: 26.4, roe: 39.2, roa: 21.8, revGrowth: 6.8, epsGrowth: 12.4, debtToEquity: 34.2, currentRatio: 2.52, payoutRatio: 18.5, divStreakYears: 7 },
  { symbol: 'US:LRCX', nameZh: '科林研發 Lam Research', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '半導體設備', marketCapB: 98, pe: 23.6, pb: 11.4, divYield: 1.18, peg: 1.45, beta: 1.48, ps: 6.4, evEbitda: 19.8, grossMargin: 47.8, operatingMargin: 29.8, netMargin: 25.4, roe: 48.2, roa: 20.6, revGrowth: 11.2, epsGrowth: 16.5, debtToEquity: 58.0, currentRatio: 2.64, payoutRatio: 26.8, divStreakYears: 10 },
  { symbol: 'US:TXN', nameZh: '德州儀器 Texas Instruments', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '類比晶片', marketCapB: 175, pe: 35.8, pb: 10.2, divYield: 2.82, peg: 2.4, beta: 1.02, ps: 11.2, evEbitda: 23.6, grossMargin: 58.6, operatingMargin: 35.4, netMargin: 31.2, roe: 29.8, roa: 14.5, revGrowth: -3.2, epsGrowth: -6.4, debtToEquity: 81.4, currentRatio: 4.12, payoutRatio: 96.0, divStreakYears: 21 },
  { symbol: 'US:ANET', nameZh: 'Arista Networks 網通', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: 'AI 資料中心網通', marketCapB: 132, pe: 46.2, pb: 14.8, divYield: 0, peg: 1.92, beta: 1.16, ps: 19.8, evEbitda: 41.2, grossMargin: 64.2, operatingMargin: 42.4, netMargin: 39.6, roe: 32.8, roa: 24.2, revGrowth: 18.6, epsGrowth: 24.5, debtToEquity: 0.4, currentRatio: 4.35, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:CRM', nameZh: '賽富時 Salesforce', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '雲端與軟體', marketCapB: 318, pe: 32.4, pb: 5.4, divYield: 0.48, peg: 1.58, beta: 1.28, ps: 8.6, evEbitda: 25.4, grossMargin: 76.4, operatingMargin: 21.8, netMargin: 16.4, roe: 10.6, roa: 6.4, revGrowth: 9.2, epsGrowth: 18.4, debtToEquity: 18.6, currentRatio: 1.08, payoutRatio: 14.2, divStreakYears: 1 },
  { symbol: 'US:NOW', nameZh: 'ServiceNow 企業雲', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: '雲端與軟體', marketCapB: 215, pe: 68.4, pb: 23.2, divYield: 0, peg: 2.35, beta: 0.98, ps: 20.4, evEbitda: 56.2, grossMargin: 79.2, operatingMargin: 13.8, netMargin: 12.6, roe: 16.4, roa: 7.2, revGrowth: 22.8, epsGrowth: 28.4, debtToEquity: 24.2, currentRatio: 1.12, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:ADBE', nameZh: '奧多比 Adobe', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '雲端與軟體', marketCapB: 212, pe: 26.8, pb: 14.2, divYield: 0, peg: 1.72, beta: 1.29, ps: 9.8, evEbitda: 22.4, grossMargin: 88.6, operatingMargin: 36.2, netMargin: 26.4, roe: 38.4, roa: 18.8, revGrowth: 10.8, epsGrowth: 14.6, debtToEquity: 41.2, currentRatio: 1.14, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:PANW', nameZh: 'Palo Alto 資安', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '網路資安', marketCapB: 126, pe: 58.2, pb: 22.5, divYield: 0, peg: 2.45, beta: 1.14, ps: 15.2, evEbitda: 48.6, grossMargin: 74.4, operatingMargin: 12.6, netMargin: 15.8, roe: 26.5, roa: 8.4, revGrowth: 14.8, epsGrowth: 19.2, debtToEquity: 22.4, currentRatio: 0.92, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:CRWD', nameZh: 'CrowdStrike 資安', exchangeZh: '那斯達克', sectorZh: '科技', industryZh: '網路資安', marketCapB: 88, pe: 86.4, pb: 28.6, divYield: 0, peg: 2.55, beta: 1.09, ps: 23.4, evEbitda: 74.0, grossMargin: 75.2, operatingMargin: 6.4, netMargin: 5.8, roe: 7.4, roa: 3.1, revGrowth: 29.4, epsGrowth: 32.0, debtToEquity: 26.8, currentRatio: 1.78, payoutRatio: 0, divStreakYears: 0 },
  { symbol: 'US:DELL', nameZh: '戴爾科技 Dell', exchangeZh: '紐約證交所', sectorZh: '科技', industryZh: 'AI 伺服器硬體', marketCapB: 82, pe: 16.4, pb: 18.2, divYield: 1.54, peg: 1.08, beta: 1.06, ps: 0.88, evEbitda: 10.6, grossMargin: 22.4, operatingMargin: 6.8, netMargin: 4.5, roe: 48.0, roa: 5.4, revGrowth: 9.8, epsGrowth: 16.4, debtToEquity: 210.0, currentRatio: 0.84, payoutRatio: 26.5, divStreakYears: 3 },
  // 金融（支付、投行、資管）
  { symbol: 'US:MA', nameZh: '萬事達卡 Mastercard', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '支付網路', marketCapB: 485, pe: 36.4, pb: 62.5, divYield: 0.56, peg: 2.15, beta: 1.06, ps: 17.6, evEbitda: 27.4, grossMargin: 100.0, operatingMargin: 58.2, netMargin: 46.8, roe: 174.0, roa: 29.4, revGrowth: 12.2, epsGrowth: 16.4, debtToEquity: 235.0, currentRatio: 1.18, payoutRatio: 19.6, divStreakYears: 13 },
  { symbol: 'US:GS', nameZh: '高盛 Goldman Sachs', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '投資銀行', marketCapB: 182, pe: 15.2, pb: 1.74, divYield: 2.08, peg: 1.24, beta: 1.38, ps: 3.6, evEbitda: 11.4, grossMargin: 62.0, operatingMargin: 31.2, netMargin: 24.8, roe: 12.6, roa: 0.82, revGrowth: 16.4, epsGrowth: 28.5, debtToEquity: 245.0, currentRatio: 1.06, payoutRatio: 31.4, divStreakYears: 12 },
  { symbol: 'US:BLK', nameZh: '貝萊德 BlackRock', exchangeZh: '紐約證交所', sectorZh: '金融', industryZh: '資產管理', marketCapB: 158, pe: 24.8, pb: 3.72, divYield: 1.98, peg: 1.84, beta: 1.26, ps: 7.8, evEbitda: 18.6, grossMargin: 49.4, operatingMargin: 37.8, netMargin: 31.6, roe: 15.4, roa: 4.8, revGrowth: 14.2, epsGrowth: 13.8, debtToEquity: 28.4, currentRatio: 1.65, payoutRatio: 48.2, divStreakYears: 15 },
  // 醫療保健（製藥、醫材）
  { symbol: 'US:ABBV', nameZh: '艾伯維 AbbVie', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '生技製藥', marketCapB: 312, pe: 16.4, pb: 48.2, divYield: 3.68, peg: 1.85, beta: 0.58, ps: 5.6, evEbitda: 14.2, grossMargin: 70.4, operatingMargin: 33.8, netMargin: 19.4, roe: 68.5, roa: 6.4, revGrowth: 4.2, epsGrowth: 8.6, debtToEquity: 380.0, currentRatio: 0.78, payoutRatio: 56.2, divStreakYears: 52 },
  { symbol: 'US:MRK', nameZh: '默沙東 Merck', exchangeZh: '紐約證交所', sectorZh: '醫療保健', industryZh: '生技製藥', marketCapB: 252, pe: 11.8, pb: 5.6, divYield: 3.18, peg: 1.12, beta: 0.41, ps: 3.9, evEbitda: 10.4, grossMargin: 76.2, operatingMargin: 32.4, netMargin: 24.8, roe: 34.2, roa: 13.6, revGrowth: 6.8, epsGrowth: 12.4, debtToEquity: 84.5, currentRatio: 1.38, payoutRatio: 38.4, divStreakYears: 14 },
  { symbol: 'US:ISRG', nameZh: '直覺手術 Intuitive Surgical', exchangeZh: '那斯達克', sectorZh: '醫療保健', industryZh: '手術機器人醫材', marketCapB: 186, pe: 72.4, pb: 11.8, divYield: 0, peg: 3.2, beta: 1.34, ps: 22.8, evEbitda: 56.4, grossMargin: 67.4, operatingMargin: 28.6, netMargin: 27.8, roe: 15.8, roa: 13.4, revGrowth: 16.4, epsGrowth: 21.8, debtToEquity: 0.8, currentRatio: 5.12, payoutRatio: 0, divStreakYears: 0 },
  // 工業與重電（航太、機械、電力設備）
  { symbol: 'US:CAT', nameZh: '開拓重工 Caterpillar', exchangeZh: '紐約證交所', sectorZh: '工業與重電', industryZh: '重型機械與基建', marketCapB: 184, pe: 17.6, pb: 9.4, divYield: 1.48, peg: 1.68, beta: 1.14, ps: 2.8, evEbitda: 13.4, grossMargin: 36.2, operatingMargin: 20.8, netMargin: 16.4, roe: 54.6, roa: 12.4, revGrowth: 3.4, epsGrowth: 9.6, debtToEquity: 195.0, currentRatio: 1.38, payoutRatio: 25.4, divStreakYears: 31 },
  { symbol: 'US:ETN', nameZh: '伊頓 Eaton 電力管理', exchangeZh: '紐約證交所', sectorZh: '工業與重電', industryZh: '電網與資料中心電力', marketCapB: 138, pe: 31.8, pb: 7.4, divYield: 1.08, peg: 2.15, beta: 1.16, ps: 5.6, evEbitda: 24.8, grossMargin: 38.2, operatingMargin: 19.6, netMargin: 15.4, roe: 20.2, roa: 9.8, revGrowth: 8.6, epsGrowth: 14.8, debtToEquity: 49.5, currentRatio: 1.48, payoutRatio: 35.2, divStreakYears: 15 },
  { symbol: 'US:GEV', nameZh: 'GE Vernova 電力設備', exchangeZh: '紐約證交所', sectorZh: '工業與重電', industryZh: '渦輪發電與電網', marketCapB: 92, pe: 48.5, pb: 9.8, divYield: 0.28, peg: 1.42, beta: 1.35, ps: 2.6, evEbitda: 34.2, grossMargin: 17.8, operatingMargin: 5.4, netMargin: 4.8, roe: 16.2, roa: 3.8, revGrowth: 11.4, epsGrowth: 42.0, debtToEquity: 14.2, currentRatio: 1.18, payoutRatio: 12.0, divStreakYears: 1 },
  { symbol: 'US:HON', nameZh: '漢威聯合 Honeywell', exchangeZh: '那斯達克', sectorZh: '工業與重電', industryZh: '航太與自動化', marketCapB: 148, pe: 22.8, pb: 8.2, divYield: 1.98, peg: 2.25, beta: 1.02, ps: 3.9, evEbitda: 17.8, grossMargin: 38.4, operatingMargin: 20.2, netMargin: 15.2, roe: 32.4, roa: 8.6, revGrowth: 5.2, epsGrowth: 8.4, debtToEquity: 142.0, currentRatio: 1.28, payoutRatio: 44.5, divStreakYears: 14 },
  { symbol: 'US:LMT', nameZh: '洛克希德馬丁 Lockheed', exchangeZh: '紐約證交所', sectorZh: '工業與重電', industryZh: '國防航太', marketCapB: 118, pe: 18.2, pb: 16.4, divYield: 2.64, peg: 2.3, beta: 0.48, ps: 1.68, evEbitda: 14.2, grossMargin: 12.6, operatingMargin: 12.1, netMargin: 9.6, roe: 88.4, roa: 11.8, revGrowth: 5.4, epsGrowth: 6.8, debtToEquity: 245.0, currentRatio: 1.24, payoutRatio: 46.8, divStreakYears: 22 },
  // 能源與公用事業（油氣、核能、潔淨電力）
  { symbol: 'US:CVX', nameZh: '雪佛龍 Chevron', exchangeZh: '紐約證交所', sectorZh: '能源與公用', industryZh: '石油與天然氣', marketCapB: 274, pe: 14.6, pb: 1.72, divYield: 4.24, peg: 1.82, beta: 0.96, ps: 1.42, evEbitda: 7.8, grossMargin: 32.6, operatingMargin: 13.2, netMargin: 9.4, roe: 11.6, roa: 6.8, revGrowth: 1.8, epsGrowth: 4.2, debtToEquity: 15.4, currentRatio: 1.26, payoutRatio: 61.5, divStreakYears: 37 },
  { symbol: 'US:NEE', nameZh: '新紀元能源 NextEra', exchangeZh: '紐約證交所', sectorZh: '能源與公用', industryZh: '公用事業與綠電', marketCapB: 148, pe: 21.4, pb: 3.05, divYield: 2.86, peg: 2.45, beta: 0.56, ps: 5.6, evEbitda: 14.8, grossMargin: 56.4, operatingMargin: 31.2, netMargin: 26.8, roe: 13.4, roa: 3.9, revGrowth: 6.4, epsGrowth: 8.2, debtToEquity: 148.0, currentRatio: 0.58, payoutRatio: 61.2, divStreakYears: 30 },
  { symbol: 'US:CEG', nameZh: '星座能源 Constellation', exchangeZh: '那斯達克', sectorZh: '能源與公用', industryZh: '核能與 AI 電力', marketCapB: 78, pe: 28.6, pb: 6.2, divYield: 0.56, peg: 1.88, beta: 0.92, ps: 3.2, evEbitda: 17.4, grossMargin: 28.4, operatingMargin: 16.8, netMargin: 12.2, roe: 24.5, roa: 5.8, revGrowth: 8.2, epsGrowth: 18.4, debtToEquity: 72.4, currentRatio: 1.32, payoutRatio: 16.5, divStreakYears: 3 },
  { symbol: 'US:DUK', nameZh: '杜克能源 Duke Energy', exchangeZh: '紐約證交所', sectorZh: '能源與公用', industryZh: '公用事業電力', marketCapB: 86, pe: 18.4, pb: 1.78, divYield: 3.76, peg: 2.85, beta: 0.44, ps: 2.9, evEbitda: 12.4, grossMargin: 48.2, operatingMargin: 26.4, netMargin: 15.2, roe: 9.4, roa: 2.6, revGrowth: 4.1, epsGrowth: 5.8, debtToEquity: 164.0, currentRatio: 0.72, payoutRatio: 69.5, divStreakYears: 19 },
  // 非必需消費（零售、餐飲）
  { symbol: 'US:HD', nameZh: '家得寶 Home Depot', exchangeZh: '紐約證交所', sectorZh: '非必需消費', industryZh: '居家修繕零售', marketCapB: 392, pe: 26.4, pb: 68.0, divYield: 2.28, peg: 2.9, beta: 1.02, ps: 2.5, evEbitda: 18.4, grossMargin: 33.4, operatingMargin: 13.8, netMargin: 9.6, roe: 210.0, roa: 18.4, revGrowth: 3.2, epsGrowth: 5.8, debtToEquity: 420.0, currentRatio: 1.24, payoutRatio: 59.4, divStreakYears: 15 },
  { symbol: 'US:MCD', nameZh: '麥當勞 McDonald\'s', exchangeZh: '紐約證交所', sectorZh: '非必需消費', industryZh: '餐飲連鎖', marketCapB: 212, pe: 24.8, pb: 32.0, divYield: 2.42, peg: 2.7, beta: 0.68, ps: 8.2, evEbitda: 17.6, grossMargin: 56.8, operatingMargin: 45.8, netMargin: 32.4, roe: 95.0, roa: 14.8, revGrowth: 3.6, epsGrowth: 6.4, debtToEquity: 320.0, currentRatio: 1.18, payoutRatio: 58.2, divStreakYears: 48 },
  // 原物料（工業氣體、銅礦）
  { symbol: 'US:LIN', nameZh: '林德氣體 Linde', exchangeZh: '那斯達克', sectorZh: '原物料', industryZh: '工業特用氣體', marketCapB: 218, pe: 29.4, pb: 5.6, divYield: 1.22, peg: 2.45, beta: 0.89, ps: 6.6, evEbitda: 18.8, grossMargin: 47.8, operatingMargin: 26.2, netMargin: 19.6, roe: 16.4, roa: 8.2, revGrowth: 3.4, epsGrowth: 10.6, debtToEquity: 54.2, currentRatio: 0.94, payoutRatio: 36.2, divStreakYears: 31 },
  { symbol: 'US:FCX', nameZh: '自由港麥克莫蘭 Freeport', exchangeZh: '紐約證交所', sectorZh: '原物料', industryZh: '銅礦與金屬', marketCapB: 62, pe: 24.6, pb: 3.45, divYield: 1.42, peg: 1.54, beta: 1.88, ps: 2.4, evEbitda: 8.4, grossMargin: 34.2, operatingMargin: 27.6, netMargin: 9.8, roe: 12.6, roa: 6.4, revGrowth: 11.8, epsGrowth: 18.6, debtToEquity: 35.4, currentRatio: 2.45, payoutRatio: 38.4, divStreakYears: 4 },
  // 營建不動產 REITs
  { symbol: 'US:PLD', nameZh: '普洛斯 Prologis 物流地產', exchangeZh: '紐約證交所', sectorZh: '營建不動產', industryZh: '工業物流 REITs', marketCapB: 104, pe: 31.2, pb: 1.98, divYield: 3.48, peg: 2.6, beta: 1.12, ps: 12.8, evEbitda: 22.4, grossMargin: 74.2, operatingMargin: 44.6, netMargin: 38.2, roe: 6.4, roa: 3.6, revGrowth: 6.8, epsGrowth: 8.4, debtToEquity: 58.2, currentRatio: 0.86, payoutRatio: 74.5, divStreakYears: 11 },
  { symbol: 'US:AMT', nameZh: '美國電塔 American Tower', exchangeZh: '紐約證交所', sectorZh: '營建不動產', industryZh: '通訊基地台 REITs', marketCapB: 96, pe: 32.8, pb: 22.4, divYield: 3.24, peg: 2.8, beta: 0.84, ps: 8.8, evEbitda: 18.6, grossMargin: 72.4, operatingMargin: 42.2, netMargin: 26.8, roe: 48.0, roa: 4.8, revGrowth: 4.2, epsGrowth: 7.4, debtToEquity: 380.0, currentRatio: 0.72, payoutRatio: 76.2, divStreakYears: 12 },
  { symbol: 'US:O', nameZh: 'Realty Income 月配息 REIT', exchangeZh: '紐約證交所', sectorZh: '營建不動產', industryZh: '零售商辦 REITs', marketCapB: 52, pe: 36.4, pb: 1.32, divYield: 5.56, peg: 3.1, beta: 0.94, ps: 10.4, evEbitda: 16.8, grossMargin: 91.2, operatingMargin: 41.4, netMargin: 19.6, roe: 3.6, roa: 2.1, revGrowth: 14.2, epsGrowth: 4.6, debtToEquity: 68.5, currentRatio: 1.45, payoutRatio: 75.8, divStreakYears: 30 },
  // ETF
  { symbol: 'US:SPY', nameZh: 'SPDR 標普500 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '大盤市值型', marketCapB: 620, pe: 25.4, pb: 4.8, divYield: 1.22, peg: null, beta: 1.0, isEtf: true },
  { symbol: 'US:QQQ', nameZh: 'Invesco 那斯達克100 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '科技成長型', marketCapB: 315, pe: 32.1, pb: 7.6, divYield: 0.58, peg: null, beta: 1.18, isEtf: true },
  { symbol: 'US:SMH', nameZh: 'VanEck 半導體 ETF', exchangeZh: '美股 ETF', sectorZh: 'ETF 指數', industryZh: '半導體主題', marketCapB: 26, pe: 33.8, pb: 8.2, divYield: 0.44, peg: null, beta: 1.48, isEtf: true },
];

// 台股 26 檔核心權值與高息龍頭財報參考指標（股價、P/E、P/B、殖利率由 TWSE 即時覆蓋）
export const TW_CORE_FUNDAMENTALS = {
  '2330': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 28100, pe: 23.4, pb: 7.1, divYield: 1.48, peg: 0.98, beta: 1.15, ps: 9.8, evEbitda: 14.6, grossMargin: 56.5, operatingMargin: 45.1, netMargin: 39.2, roe: 28.4, roa: 17.6, revGrowth: 31.8, epsGrowth: 36.2, debtToEquity: 26.2, currentRatio: 2.45, payoutRatio: 37.8, divStreakYears: 20 },
  '2317': { sectorZh: '科技', industryZh: '其他電子業', marketCapB: 2670, pe: 16.8, pb: 1.72, divYield: 2.85, peg: 0.92, beta: 1.18, ps: 0.42, evEbitda: 9.4, grossMargin: 6.4, operatingMargin: 2.9, netMargin: 2.4, roe: 10.8, roa: 4.1, revGrowth: 14.5, epsGrowth: 18.6, debtToEquity: 86.5, currentRatio: 1.48, payoutRatio: 52.4, divStreakYears: 24 },
  '2454': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 2250, pe: 21.5, pb: 5.8, divYield: 3.92, peg: 1.12, beta: 1.22, ps: 4.2, evEbitda: 18.2, grossMargin: 49.4, operatingMargin: 19.6, netMargin: 19.8, roe: 26.2, roa: 15.8, revGrowth: 21.5, epsGrowth: 28.4, debtToEquity: 2.8, currentRatio: 2.15, payoutRatio: 82.0, divStreakYears: 22 },
  '2308': { sectorZh: '科技', industryZh: '電子零組件業', marketCapB: 1085, pe: 29.2, pb: 5.1, divYield: 1.65, peg: 1.45, beta: 0.96, ps: 2.6, evEbitda: 17.4, grossMargin: 32.4, operatingMargin: 11.8, netMargin: 9.2, roe: 17.6, roa: 8.6, revGrowth: 9.8, epsGrowth: 14.2, debtToEquity: 34.5, currentRatio: 1.82, payoutRatio: 49.5, divStreakYears: 25 },
  '2382': { sectorZh: '科技', industryZh: '電腦及週邊設備業', marketCapB: 1135, pe: 19.8, pb: 5.4, divYield: 3.12, peg: 0.85, beta: 1.38, ps: 0.86, evEbitda: 14.2, grossMargin: 8.2, operatingMargin: 4.6, netMargin: 4.1, roe: 28.5, roa: 7.2, revGrowth: 28.6, epsGrowth: 34.5, debtToEquity: 92.4, currentRatio: 1.36, payoutRatio: 74.2, divStreakYears: 22 },
  '2881': { sectorZh: '金融', industryZh: '金融保險', marketCapB: 1245, pe: 10.6, pb: 1.32, divYield: 3.45, peg: 0.95, beta: 0.84, ps: 2.8, evEbitda: 9.2, grossMargin: 42.0, operatingMargin: 28.5, netMargin: 24.6, roe: 14.6, roa: 1.12, revGrowth: 18.2, epsGrowth: 26.4, debtToEquity: 95.0, currentRatio: 1.18, payoutRatio: 42.5, divStreakYears: 20 },
  '2882': { sectorZh: '金融', industryZh: '金融保險', marketCapB: 1005, pe: 10.2, pb: 1.24, divYield: 3.22, peg: 0.91, beta: 0.82, ps: 2.4, evEbitda: 8.8, grossMargin: 40.5, operatingMargin: 25.4, netMargin: 21.8, roe: 12.8, roa: 0.95, revGrowth: 16.4, epsGrowth: 24.8, debtToEquity: 104.0, currentRatio: 1.15, payoutRatio: 40.2, divStreakYears: 18 },
  '2891': { sectorZh: '金融', industryZh: '金融保險', marketCapB: 750, pe: 11.4, pb: 1.65, divYield: 4.82, peg: 1.05, beta: 0.72, ps: 3.6, evEbitda: 9.6, grossMargin: 52.0, operatingMargin: 36.2, netMargin: 31.2, roe: 15.4, roa: 0.88, revGrowth: 12.4, epsGrowth: 16.2, debtToEquity: 88.0, currentRatio: 1.14, payoutRatio: 56.8, divStreakYears: 19 },
  '2886': { sectorZh: '金融', industryZh: '金融保險', marketCapB: 585, pe: 15.8, pb: 1.58, divYield: 3.85, peg: 1.35, beta: 0.58, ps: 4.4, evEbitda: 12.4, grossMargin: 54.0, operatingMargin: 38.4, netMargin: 32.8, roe: 10.4, roa: 0.82, revGrowth: 7.2, epsGrowth: 9.4, debtToEquity: 82.0, currentRatio: 1.16, payoutRatio: 64.5, divStreakYears: 22 },
  '2884': { sectorZh: '金融', industryZh: '金融保險', marketCapB: 455, pe: 17.2, pb: 1.78, divYield: 4.35, peg: 1.42, beta: 0.62, ps: 4.2, evEbitda: 13.1, grossMargin: 55.0, operatingMargin: 34.8, netMargin: 29.4, roe: 10.8, roa: 0.72, revGrowth: 11.2, epsGrowth: 12.5, debtToEquity: 85.0, currentRatio: 1.15, payoutRatio: 72.0, divStreakYears: 18 },
  '2603': { sectorZh: '航運', industryZh: '航運業', marketCapB: 482, pe: 4.6, pb: 0.96, divYield: 8.95, peg: 0.55, beta: 1.34, ps: 1.1, evEbitda: 3.4, grossMargin: 34.6, operatingMargin: 29.8, netMargin: 28.4, roe: 21.8, roa: 13.2, revGrowth: 42.5, epsGrowth: 68.0, debtToEquity: 38.5, currentRatio: 2.35, payoutRatio: 45.0, divStreakYears: 5 },
  '2609': { sectorZh: '航運', industryZh: '航運業', marketCapB: 265, pe: 5.4, pb: 0.82, divYield: 7.4, peg: 0.62, beta: 1.29, ps: 1.2, evEbitda: 3.8, grossMargin: 31.2, operatingMargin: 26.4, netMargin: 24.8, roe: 16.4, roa: 10.6, revGrowth: 36.2, epsGrowth: 54.0, debtToEquity: 24.5, currentRatio: 3.12, payoutRatio: 42.0, divStreakYears: 5 },
  '2303': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 588, pe: 11.6, pb: 1.56, divYield: 6.45, peg: 1.28, beta: 0.94, ps: 2.5, evEbitda: 6.8, grossMargin: 33.8, operatingMargin: 23.4, netMargin: 22.8, roe: 13.8, roa: 9.2, revGrowth: 4.6, epsGrowth: -4.2, debtToEquity: 18.4, currentRatio: 2.25, payoutRatio: 68.5, divStreakYears: 15 },
  '3231': { sectorZh: '科技', industryZh: '電腦及週邊設備業', marketCapB: 325, pe: 17.9, pb: 2.65, divYield: 2.42, peg: 0.78, beta: 1.45, ps: 0.34, evEbitda: 10.6, grossMargin: 8.1, operatingMargin: 3.6, netMargin: 1.9, roe: 15.2, roa: 4.4, revGrowth: 19.8, epsGrowth: 26.5, debtToEquity: 112.0, currentRatio: 1.28, payoutRatio: 54.0, divStreakYears: 19 },
  '3711': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 710, pe: 20.4, pb: 2.35, divYield: 3.25, peg: 1.18, beta: 1.12, ps: 1.2, evEbitda: 9.5, grossMargin: 16.4, operatingMargin: 7.2, netMargin: 5.8, roe: 11.4, roa: 5.2, revGrowth: 6.4, epsGrowth: 14.5, debtToEquity: 68.2, currentRatio: 1.32, payoutRatio: 64.0, divStreakYears: 12 },
  '2412': { sectorZh: '通訊服務', industryZh: '通信網路業', marketCapB: 965, pe: 25.4, pb: 2.58, divYield: 3.88, peg: 3.2, beta: 0.25, ps: 4.3, evEbitda: 11.4, grossMargin: 36.8, operatingMargin: 21.2, netMargin: 16.8, roe: 9.8, roa: 7.2, revGrowth: 2.4, epsGrowth: 2.8, debtToEquity: 11.5, currentRatio: 1.26, payoutRatio: 98.0, divStreakYears: 24 },
  '1216': { sectorZh: '必需消費', industryZh: '食品工業', marketCapB: 472, pe: 21.8, pb: 3.45, divYield: 3.65, peg: 1.95, beta: 0.45, ps: 0.76, evEbitda: 10.8, grossMargin: 32.6, operatingMargin: 6.4, netMargin: 3.6, roe: 16.2, roa: 5.8, revGrowth: 11.4, epsGrowth: 12.2, debtToEquity: 96.0, currentRatio: 1.12, payoutRatio: 82.0, divStreakYears: 23 },
  '2357': { sectorZh: '科技', industryZh: '電腦及週邊設備業', marketCapB: 458, pe: 14.2, pb: 1.82, divYield: 4.15, peg: 0.89, beta: 1.08, ps: 0.84, evEbitda: 11.2, grossMargin: 16.8, operatingMargin: 5.4, netMargin: 5.6, roe: 13.6, roa: 6.4, revGrowth: 16.2, epsGrowth: 42.0, debtToEquity: 28.4, currentRatio: 1.72, payoutRatio: 62.5, divStreakYears: 24 },
  '3008': { sectorZh: '科技', industryZh: '光電業', marketCapB: 345, pe: 15.1, pb: 2.04, divYield: 3.28, peg: 1.02, beta: 0.98, ps: 6.1, evEbitda: 10.4, grossMargin: 51.2, operatingMargin: 39.4, netMargin: 38.6, roe: 14.2, roa: 11.8, revGrowth: 18.6, epsGrowth: 24.2, debtToEquity: 3.4, currentRatio: 5.42, payoutRatio: 50.2, divStreakYears: 22 },
  '2379': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 278, pe: 18.6, pb: 5.95, divYield: 4.12, peg: 1.08, beta: 1.05, ps: 2.5, evEbitda: 14.8, grossMargin: 50.4, operatingMargin: 13.8, netMargin: 13.6, roe: 32.4, roa: 13.4, revGrowth: 19.2, epsGrowth: 38.4, debtToEquity: 22.5, currentRatio: 1.94, payoutRatio: 78.0, divStreakYears: 20 },
  '3034': { sectorZh: '科技', industryZh: '半導體業', marketCapB: 312, pe: 14.8, pb: 4.42, divYield: 5.85, peg: 1.15, beta: 1.11, ps: 2.9, evEbitda: 11.6, grossMargin: 41.2, operatingMargin: 21.8, netMargin: 20.2, roe: 31.2, roa: 19.6, revGrowth: 4.2, epsGrowth: 5.8, debtToEquity: 4.8, currentRatio: 2.48, payoutRatio: 84.5, divStreakYears: 22 },
  '2327': { sectorZh: '科技', industryZh: '電子零組件業', marketCapB: 280, pe: 13.6, pb: 1.92, divYield: 3.72, peg: 0.94, beta: 1.16, ps: 2.4, evEbitda: 9.8, grossMargin: 34.8, operatingMargin: 19.2, netMargin: 16.4, roe: 14.2, roa: 7.4, revGrowth: 12.6, epsGrowth: 16.8, debtToEquity: 64.5, currentRatio: 1.92, payoutRatio: 48.0, divStreakYears: 16 },
  '0050': { sectorZh: 'ETF 指數', industryZh: '台股市值型 ETF', marketCapB: 430, pe: 19.2, pb: 2.6, divYield: 2.65, peg: null, beta: 1.0, isEtf: true },
  '0056': { sectorZh: 'ETF 指數', industryZh: '高股息 ETF', marketCapB: 365, pe: 13.5, pb: 1.75, divYield: 8.6, peg: null, beta: 0.85, isEtf: true },
  '00878': { sectorZh: 'ETF 指數', industryZh: '永續高股息 ETF', marketCapB: 385, pe: 13.8, pb: 1.68, divYield: 8.4, peg: null, beta: 0.78, isEtf: true },
  '00919': { sectorZh: 'ETF 指數', industryZh: '精選高息 ETF', marketCapB: 310, pe: 12.1, pb: 1.55, divYield: 10.2, peg: null, beta: 0.88, isEtf: true },
};

const US_FUNDAMENTAL_MAP = new Map(US_CORE_FUNDAMENTALS.map((u) => [u.symbol, u]));

export function lookupCoreFundamentals(symbol) {
  if (!symbol) return null;
  if (US_FUNDAMENTAL_MAP.has(symbol)) return US_FUNDAMENTAL_MAP.get(symbol);
  if (symbol.startsWith('TW:')) {
    const code = symbol.slice(3);
    if (TW_CORE_FUNDAMENTALS[code]) return TW_CORE_FUNDAMENTALS[code];
  }
  return null;
}

const SECTOR_BASE_PE = {
  科技: 26,
  通訊服務: 22,
  非必需消費: 24,
  必需消費: 21,
  醫療保健: 22,
  金融: 13.5,
  能源: 12.5,
  能源與公用: 16,
  工業與重電: 19,
  原物料: 14,
  航運: 7.5,
  傳產原物料: 14,
  營建不動產: 14,
};

const CYCLICAL_SYMBOLS = new Set([
  'TW:2408', // 南亞科
  'TW:2344', // 華邦電
  'TW:2337', // 旺宏
  'TW:2409', // 友達
  'TW:3481', // 群創
  'TW:6116', // 彩晶
  'TW:3006', // 晶豪科
  'TW:2603', // 長榮
  'TW:2609', // 陽明
  'TW:2615', // 萬海
  'TW:2002', // 中鋼
  'TW:1301', // 台塑
  'TW:1303', // 南亞
  'TW:1326', // 台化
  'TW:6505', // 台塑化
  'US:MU',
  'US:XOM',
  'US:CVX',
  'US:FCX',
]);

function detectValuationProfile({ symbol, sectorZh, industryZh, nameZh }) {
  const ind = `${industryZh || ''} ${nameZh || ''}`;
  if (
    (symbol && CYCLICAL_SYMBOLS.has(symbol)) ||
    sectorZh === '航運' ||
    sectorZh === '原物料' ||
    sectorZh === '傳產原物料' ||
    /(記憶體|面板|石油|天然氣|鋼鐵|塑膠|水泥|造紙|玻璃|橡膠|銅礦|航運|貨櫃)/.test(ind)
  ) {
    return { key: 'cyclical', labelZh: '景氣循環模型' };
  }
  if (
    sectorZh === '金融' ||
    sectorZh === '營建不動產' ||
    /(銀行|金控|壽險|REIT|不動產|營建)/.test(ind)
  ) {
    return { key: 'financial', labelZh: '金融淨值模型' };
  }
  if (
    sectorZh === '科技' ||
    sectorZh === '通訊服務' ||
    sectorZh === '醫療保健' ||
    sectorZh === '非必需消費'
  ) {
    return { key: 'growth', labelZh: '成長股模型' };
  }
  return { key: 'value', labelZh: '價值防禦模型' };
}

/**
 * 1. 多模型公允價值區間估算 (Fair Value Range — 依產業流派分流 + 景氣循環防呆 + 單模型信心標記)
 */
export function computeFairValue({
  symbol,
  price,
  pe,
  pb,
  peg,
  divYield,
  roe,
  epsGrowth,
  sectorZh,
  industryZh,
  nameZh,
  isEtf,
}) {
  if (isEtf || !price || price <= 0) return null;

  const profile = detectValuationProfile({ symbol, sectorZh, industryZh, nameZh });
  const models = [];
  const eps = pe && pe > 0 ? price / pe : null;
  const bvps = pb && pb > 0 ? price / pb : null;

  if (profile.key === 'cyclical') {
    // 景氣循環股（記憶體、面板、航運、原物料、油氣）：以 P/B 淨值區間為主、保守週期本益比為輔，防止獲利高峰低 P/E 陷阱
    if (bvps && bvps > 0) {
      const fairPb =
        roe !== null && roe !== undefined && roe > 6
          ? clamp(0.95 + roe / 18, 1.0, 2.2)
          : 1.35;
      models.push({ nameZh: '景氣循環淨值模型 (P/B)', value: round(bvps * fairPb) });
    }
    if (eps && eps > 0) {
      const isPeakTrap = pe < 9 && pb !== null && pb >= 1.8;
      const baseCyclePe = sectorZh === '航運' ? 7.5 : isPeakTrap ? 9.5 : 11.5;
      let cycleVal = eps * baseCyclePe;
      // 防止獲利高峰年 EPS 過高把合理價拉離淨值太多
      if (bvps && bvps > 0 && cycleVal > bvps * 2.2) {
        cycleVal = bvps * 2.2;
      }
      models.push({ nameZh: '保守週期本益比模型', value: round(cycleVal) });
    }
    if (divYield && divYield >= 2.5) {
      const divVal = price * (divYield / 5.5);
      if (divVal >= price * 0.45 && divVal <= price * 1.7) {
        models.push({ nameZh: '週期股息收益模型', value: round(divVal) });
      }
    }
  } else if (profile.key === 'financial') {
    // 金融股與營建／REITs：以 ROE 合理淨值比為核心
    if (bvps && bvps > 0) {
      const fairPb =
        roe !== null && roe !== undefined && roe > 4
          ? clamp(roe / 9.2, 0.85, 3.0)
          : 1.35;
      models.push({ nameZh: 'ROE 淨值倍數模型 (P/B)', value: round(bvps * fairPb) });
    }
    if (eps && eps > 0) {
      const baseFinPe = sectorZh === '金融' ? 13.0 : 14.0;
      const roeAdj =
        roe !== null && roe !== undefined ? clamp(1 + ((roe - 12) / 100) * 0.5, 0.85, 1.28) : 1;
      models.push({ nameZh: '金融同業本益比模型', value: round(eps * clamp(baseFinPe * roeAdj, 8, 18)) });
    }
    if (divYield && divYield >= 2.0) {
      const divVal = price * (divYield / 4.2);
      if (divVal >= price * 0.5 && divVal <= price * 1.75) {
        models.push({ nameZh: '金融股息折現模型', value: round(divVal) });
      }
    }
  } else if (profile.key === 'growth') {
    // 科技、AI、通訊、醫療與成長消費：以盈餘與成長倍數為核心，不混入傳統低淨值比拉寬區間
    if (eps && eps > 0) {
      const basePe =
        sectorZh === '科技' ? 24 : sectorZh === '通訊服務' ? 21 : sectorZh === '醫療保健' ? 22 : 22;
      const roeAdj =
        roe !== null && roe !== undefined
          ? clamp(1 + ((roe - 15) / 100) * 0.45, 0.82, 1.32)
          : 1;
      const targetPe = clamp(basePe * roeAdj, 11, 35);
      models.push({ nameZh: '同業本益比品質模型', value: round(eps * targetPe) });
    }
    if (eps && eps > 0 && epsGrowth !== null && epsGrowth !== undefined && epsGrowth > 4) {
      const growthPe = clamp(epsGrowth * 0.85, 13, 36);
      models.push({ nameZh: 'PEG 成長倍數模型', value: round(eps * growthPe) });
    } else if (eps && eps > 0 && peg && peg > 0 && pe && pe > 0) {
      const impliedGrowth = pe / peg;
      const growthPe = clamp(impliedGrowth * 0.88, 13, 34);
      models.push({ nameZh: 'PEG 成長倍數模型', value: round(eps * growthPe) });
    }
    if (eps && eps > 0 && roe !== null && roe !== undefined && roe >= 12) {
      const eyPe = clamp(18.5 + (roe - 15) * 0.28, 15, 30);
      models.push({ nameZh: '盈餘殖利率品質模型', value: round(eps * eyPe) });
    }
    // 僅針對低淨值比 (P/B <= 4.0) 價值型科技股才納入葛拉漢修正價值，避免輕資產高 ROE 龍頭被淨值法嚴重低估
    if (eps && eps > 0 && bvps && bvps > 0 && pb !== null && pb <= 4.0) {
      const graham = Math.sqrt(28 * eps * bvps);
      if (graham >= price * 0.45 && graham <= price * 1.9) {
        models.push({ nameZh: '葛拉漢修正價值模型', value: round(graham) });
      }
    }
  } else {
    // 穩健防禦消費、公用事業、工業與重電
    if (eps && eps > 0) {
      const basePe = SECTOR_BASE_PE[sectorZh] || 18;
      const roeAdj =
        roe !== null && roe !== undefined ? clamp(1 + ((roe - 14) / 100) * 0.45, 0.82, 1.3) : 1;
      models.push({ nameZh: '同業本益比模型', value: round(eps * clamp(basePe * roeAdj, 9, 28)) });
    }
    if (bvps && bvps > 0 && roe !== null && roe !== undefined && roe > 5 && pb !== null && pb <= 4.8) {
      const fairPb = clamp(roe / 9.5, 0.9, 5.5);
      const val = bvps * fairPb;
      if (val >= price * 0.45 && val <= price * 1.9) {
        models.push({ nameZh: 'ROE 淨值倍數模型', value: round(val) });
      }
    }
    if (eps && eps > 0 && bvps && bvps > 0 && pb !== null && pb <= 4.5) {
      const graham = Math.sqrt(22.5 * eps * bvps);
      if (graham >= price * 0.45 && graham <= price * 1.85) {
        models.push({ nameZh: '葛拉漢修正價值模型', value: round(graham) });
      }
    }
    if (divYield && divYield >= 2.0) {
      const divVal = price * (divYield / 3.8);
      if (divVal >= price * 0.5 && divVal <= price * 1.75) {
        models.push({ nameZh: '股息殖利率折現模型', value: round(divVal) });
      }
    }
  }

  if (models.length === 0) return null;

  const vals = models.map((m) => m.value).sort((a, b) => a - b);
  const mean = vals.reduce((acc, v) => acc + v, 0) / vals.length;
  const midIdx = Math.floor(vals.length / 2);
  const median =
    vals.length % 2 === 1 ? vals[midIdx] : (vals[midIdx - 1] + vals[midIdx]) / 2;
  // 3 個以上模型時採用「均值＋中位數」混合錨定，避免單一離群模型拉偏公允價
  const avg = vals.length >= 3 ? (mean + median) / 2 : mean;
  const low = vals.length >= 2 ? vals[0] : avg * 0.88;
  const high = vals.length >= 2 ? vals[vals.length - 1] : avg * 1.12;
  const upsidePct = round(((avg - price) / price) * 100, 1);

  let labelZh = '估值合理';
  if (upsidePct >= 15) labelZh = '顯著低估';
  else if (upsidePct >= 5) labelZh = '溫和低估';
  else if (upsidePct <= -15) labelZh = '明顯高估';
  else if (upsidePct < -5) labelZh = '略微偏貴';

  const spreadRatio = avg > 0 ? (high - low) / avg : 0;
  const isSingleModel = models.length === 1;
  const uncertaintyZh = isSingleModel
    ? '高（僅 1 模型）'
    : spreadRatio > 0.38
      ? '高'
      : spreadRatio > 0.2
        ? '中'
        : '低';

  return {
    fairValue: round(avg),
    fairValueLow: round(low),
    fairValueHigh: round(high),
    fairValueUpsidePct: upsidePct,
    fairValueLabelZh: labelZh,
    fairValueUncertaintyZh: uncertaintyZh,
    fairValueModelCount: models.length,
    valuationProfileZh: profile.labelZh,
    isSingleModel,
    models,
  };
}

/**
 * 2. 財務健康 5 維度評分 (1.0 - 5.0)
 * 維度：獲利能力、相對估值、成長動能、現金流/償債安全、價格動能
 */
export function computeFinancialHealth5D({
  pe,
  pb,
  peg,
  fairValueUpsidePct,
  grossMargin,
  operatingMargin,
  netMargin,
  roe,
  roa,
  revGrowth,
  epsGrowth,
  debtToEquity,
  currentRatio,
  payoutRatio,
  return1m,
  return3m,
  return1y,
  technicalCode,
  isEtf,
}) {
  if (isEtf) return null;

  // (1) 獲利能力 Profitability (1-5)
  const profScores = [];
  if (roe !== null && roe !== undefined) {
    profScores.push(roe >= 25 ? 5 : roe >= 16 ? 4.2 : roe >= 10 ? 3.2 : roe >= 4 ? 2.2 : 1.2);
  }
  if (grossMargin !== null && grossMargin !== undefined) {
    profScores.push(grossMargin >= 55 ? 5 : grossMargin >= 35 ? 4 : grossMargin >= 20 ? 3 : 2);
  }
  if (netMargin !== null && netMargin !== undefined) {
    profScores.push(netMargin >= 22 ? 5 : netMargin >= 12 ? 4 : netMargin >= 5 ? 3 : netMargin > 0 ? 2 : 1);
  }
  if (roa !== null && roa !== undefined) {
    profScores.push(roa >= 14 ? 5 : roa >= 8 ? 4 : roa >= 3 ? 3 : roa > 0 ? 2 : 1);
  }

  // (2) 相對估值 Relative Value (1-5)
  const valScores = [];
  if (fairValueUpsidePct !== null && fairValueUpsidePct !== undefined) {
    valScores.push(
      fairValueUpsidePct >= 20
        ? 5
        : fairValueUpsidePct >= 8
          ? 4.2
          : fairValueUpsidePct >= -5
            ? 3.2
            : fairValueUpsidePct >= -18
              ? 2.2
              : 1.3
    );
  }
  if (pe !== null && pe !== undefined && pe > 0) {
    valScores.push(pe <= 14 ? 4.8 : pe <= 22 ? 3.8 : pe <= 34 ? 2.8 : pe <= 55 ? 2 : 1.2);
  }
  if (peg !== null && peg !== undefined && peg > 0) {
    valScores.push(peg <= 1.0 ? 5 : peg <= 1.5 ? 4 : peg <= 2.2 ? 3 : 1.8);
  }

  // (3) 成長動能 Growth (1-5)
  const growthScores = [];
  if (revGrowth !== null && revGrowth !== undefined) {
    growthScores.push(revGrowth >= 25 ? 5 : revGrowth >= 12 ? 4.2 : revGrowth >= 5 ? 3.2 : revGrowth >= 0 ? 2.3 : 1.2);
  }
  if (epsGrowth !== null && epsGrowth !== undefined) {
    growthScores.push(epsGrowth >= 30 ? 5 : epsGrowth >= 15 ? 4.2 : epsGrowth >= 6 ? 3.2 : epsGrowth >= 0 ? 2.2 : 1.2);
  }

  // (4) 現金流與償債安全 Cash Flow / Risk (1-5)
  const cashScores = [];
  if (debtToEquity !== null && debtToEquity !== undefined) {
    cashScores.push(debtToEquity <= 30 ? 5 : debtToEquity <= 70 ? 4 : debtToEquity <= 120 ? 3 : debtToEquity <= 180 ? 2.1 : 1.3);
  }
  if (currentRatio !== null && currentRatio !== undefined) {
    cashScores.push(currentRatio >= 2.0 ? 5 : currentRatio >= 1.4 ? 4 : currentRatio >= 1.0 ? 3 : 1.8);
  }
  if (payoutRatio !== null && payoutRatio !== undefined) {
    cashScores.push(payoutRatio === 0 || (payoutRatio > 0 && payoutRatio <= 65) ? 4.2 : payoutRatio <= 85 ? 3.2 : 2.2);
  }
  if (operatingMargin !== null && operatingMargin !== undefined) {
    cashScores.push(operatingMargin >= 25 ? 4.8 : operatingMargin >= 12 ? 3.8 : operatingMargin > 0 ? 2.8 : 1.2);
  }

  // (5) 價格動能 Price Momentum (1-5)
  const momScores = [];
  if (return1m !== null && return1m !== undefined) {
    momScores.push(return1m >= 8 ? 4.8 : return1m >= 2 ? 3.8 : return1m >= -4 ? 2.8 : 1.6);
  }
  if (return3m !== null && return3m !== undefined) {
    momScores.push(return3m >= 15 ? 5 : return3m >= 4 ? 3.8 : return3m >= -8 ? 2.6 : 1.5);
  }
  if (return1y !== null && return1y !== undefined) {
    momScores.push(return1y >= 25 ? 4.8 : return1y >= 8 ? 3.8 : return1y >= -10 ? 2.6 : 1.5);
  }
  if (technicalCode) {
    momScores.push(
      technicalCode === 'strong_buy'
        ? 4.8
        : technicalCode === 'buy'
          ? 3.9
          : technicalCode === 'neutral'
            ? 3.0
            : technicalCode === 'sell'
              ? 2.0
              : 1.2
    );
  }

  const avgArr = (arr) =>
    arr.length > 0 ? round(clamp(arr.reduce((a, b) => a + b, 0) / arr.length, 1, 5), 1) : null;

  const profitability = avgArr(profScores);
  const value = avgArr(valScores);
  const growth = avgArr(growthScores);
  const cashflow = avgArr(cashScores);
  const momentum = avgArr(momScores);

  // 至少要有獲利或估值指標才輸出綜合健康總分
  const validDims = [profitability, value, growth, cashflow, momentum].filter((v) => v !== null);
  if (validDims.length < 2 || (profitability === null && cashflow === null && growth === null)) {
    return null;
  }

  const overall = round(validDims.reduce((a, b) => a + b, 0) / validDims.length, 1);
  let healthLabelZh = '普通';
  if (overall >= 4.0) healthLabelZh = '極佳';
  else if (overall >= 3.2) healthLabelZh = '良好';
  else if (overall < 2.4) healthLabelZh = '偏弱';

  // 專業價值陷阱／錯殺黃金坑診斷提示
  let diagnosticZh = '財務體質與市場定價處於均衡區間，建議搭配同業橫向比較與技術面切入。';
  if (profitability !== null && profitability >= 3.8 && momentum !== null && momentum <= 2.5 && (value ?? 3) >= 3.3) {
    diagnosticZh =
      '潛在「錯殺黃金坑」結構：獲利體質強健但短線動能偏弱，建議搭配 NX 梯子或神奇九轉觀察止跌訊號。';
  } else if ((value ?? 0) >= 3.8 && ((profitability !== null && profitability <= 2.2) || (growth !== null && growth <= 2.0))) {
    diagnosticZh =
      '留意「價值陷阱」風險：表面估值偏低，但獲利能力或成長動能偏弱，切勿僅因低本益比貿然承接。';
  } else if (overall >= 4.0 && (momentum ?? 3) >= 3.5) {
    diagnosticZh =
      '基本面與趨勢共振：財務健康表現極佳且動能偏多，適合納入核心觀察並等待回踩支撐分批布局。';
  }

  return {
    healthScore: overall,
    healthLabelZh,
    diagnosticZh,
    breakdown: {
      profitability,
      value,
      growth,
      cashflow,
      momentum,
    },
  };
}

/**
 * 3. Piotroski F-Score (0 - 9) 財務強度九宮格
 */
export function computePiotroskiFScore({
  netMargin,
  roa,
  roe,
  grossMargin,
  operatingMargin,
  debtToEquity,
  currentRatio,
  revGrowth,
  epsGrowth,
  divStreakYears,
  isEtf,
}) {
  if (isEtf) return null;
  if (roa === null || roa === undefined || grossMargin === null || grossMargin === undefined) {
    return null;
  }
  let score = 0;
  if (roa > 0) score += 1; // 1. 正資產報酬率
  if (operatingMargin !== null && operatingMargin > 0) score += 1; // 2. 正營業現金流代理
  if (epsGrowth !== null && epsGrowth > 0) score += 1; // 3. 獲利成長改善
  if (netMargin !== null && operatingMargin !== null && operatingMargin >= netMargin * 0.85 && netMargin > 0) {
    score += 1; // 4. 本業獲利品質紮實
  }
  if (debtToEquity !== null && debtToEquity <= 85) score += 1; // 5. 低槓桿結構
  if (currentRatio !== null && currentRatio >= 1.2) score += 1; // 6. 短期償債流動性佳
  if ((divStreakYears !== null && divStreakYears >= 5) || (roe !== null && roe >= 15)) {
    score += 1; // 7. 資本配置紀律與股東回報
  }
  if (grossMargin >= 30) score += 1; // 8. 具毛利護城河
  if (revGrowth !== null && revGrowth >= 5) score += 1; // 9. 營運資產周轉與營收擴張
  return score;
}

/**
 * 整合個股完整專業洞見（供 Screener 與 InstrumentDetailModal 共用）
 */
export function buildProInsights({
  symbol,
  sectorZh,
  industryZh,
  nameZh,
  price,
  pe,
  pb,
  peg,
  divYield,
  beta,
  return1m = null,
  return3m = null,
  return1y = null,
  technicalCode = 'neutral',
}) {
  const core = lookupCoreFundamentals(symbol);
  const isEtf = Boolean(core?.isEtf || sectorZh === 'ETF 指數');
  const merged = {
    sectorZh: sectorZh || core?.sectorZh || '綜合',
    industryZh: industryZh || core?.industryZh || '',
    pe: pe ?? core?.pe ?? null,
    pb: pb ?? core?.pb ?? null,
    peg: peg ?? core?.peg ?? null,
    divYield: divYield ?? core?.divYield ?? null,
    beta: beta ?? core?.beta ?? null,
    ps: core?.ps ?? null,
    evEbitda: core?.evEbitda ?? null,
    grossMargin: core?.grossMargin ?? null,
    operatingMargin: core?.operatingMargin ?? null,
    netMargin: core?.netMargin ?? null,
    roe: core?.roe ?? null,
    roa: core?.roa ?? null,
    revGrowth: core?.revGrowth ?? null,
    epsGrowth: core?.epsGrowth ?? null,
    debtToEquity: core?.debtToEquity ?? null,
    currentRatio: core?.currentRatio ?? null,
    payoutRatio: core?.payoutRatio ?? null,
    divStreakYears: core?.divStreakYears ?? null,
    hasFullFundamentals: Boolean(core && !isEtf),
    isEtf,
  };

  const fv = computeFairValue({
    symbol,
    price,
    pe: merged.pe,
    pb: merged.pb,
    peg: merged.peg,
    divYield: merged.divYield,
    roe: merged.roe,
    epsGrowth: merged.epsGrowth,
    sectorZh: merged.sectorZh,
    industryZh: merged.industryZh,
    nameZh: nameZh || core?.nameZh || '',
    isEtf,
  });

  const health = computeFinancialHealth5D({
    pe: merged.pe,
    pb: merged.pb,
    peg: merged.peg,
    fairValueUpsidePct: fv?.fairValueUpsidePct ?? null,
    grossMargin: merged.grossMargin,
    operatingMargin: merged.operatingMargin,
    netMargin: merged.netMargin,
    roe: merged.roe,
    roa: merged.roa,
    revGrowth: merged.revGrowth,
    epsGrowth: merged.epsGrowth,
    debtToEquity: merged.debtToEquity,
    currentRatio: merged.currentRatio,
    payoutRatio: merged.payoutRatio,
    return1m,
    return3m,
    return1y,
    technicalCode,
    isEtf,
  });

  const piotroskiScore = computePiotroskiFScore({
    netMargin: merged.netMargin,
    roa: merged.roa,
    roe: merged.roe,
    grossMargin: merged.grossMargin,
    operatingMargin: merged.operatingMargin,
    debtToEquity: merged.debtToEquity,
    currentRatio: merged.currentRatio,
    revGrowth: merged.revGrowth,
    epsGrowth: merged.epsGrowth,
    divStreakYears: merged.divStreakYears,
    isEtf,
  });

  return {
    ...merged,
    fairValue: fv,
    health,
    piotroskiScore,
  };
}
