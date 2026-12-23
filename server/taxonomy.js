/**
 * 台美股自動公司分類引擎（官方證交所 33 產業 + GICS 11 大板塊 + 12 大熱門概念板塊 + 4 大產業鏈圖譜）
 * - 自動串接臺灣證券交易所官方 OpenAPI `t187ap03_L`（1,100+ 家上市公司產業別與實收資本額）
 * - 自動依面額與實收資本額計算精準台股市值（單位：十億元 / Billion）
 * - 支援一檔股票歸屬多個概念板塊與上／中／下游產業鏈位置
 */

const REGISTRY_TTL_MS = 12 * 60 * 60 * 1000; // 12 小時快取
let twseRegistryCache = {
  map: null,
  expiresAt: 0,
  updatedAt: null,
};

// 證交所官方 33 大產業別代碼表（實測對應 openapi.twse.com.tw/v1/opendata/t187ap03_L）
export const TWSE_INDUSTRY_MAP = {
  '01': { industryZh: '水泥工業', sectorZh: '原物料' },
  '02': { industryZh: '食品工業', sectorZh: '必需消費' },
  '03': { industryZh: '塑膠工業', sectorZh: '原物料' },
  '04': { industryZh: '紡織纖維', sectorZh: '原物料' },
  '05': { industryZh: '電機機械', sectorZh: '工業與重電' },
  '06': { industryZh: '電器電纜', sectorZh: '工業與重電' },
  '08': { industryZh: '玻璃陶瓷', sectorZh: '原物料' },
  '09': { industryZh: '造紙工業', sectorZh: '原物料' },
  '10': { industryZh: '鋼鐵工業', sectorZh: '原物料' },
  '11': { industryZh: '橡膠工業', sectorZh: '原物料' },
  '12': { industryZh: '汽車工業', sectorZh: '非必需消費' },
  '14': { industryZh: '建材營造', sectorZh: '營建不動產' },
  '15': { industryZh: '航運業', sectorZh: '航運' },
  '16': { industryZh: '觀光餐旅', sectorZh: '非必需消費' },
  '17': { industryZh: '金融保險', sectorZh: '金融' },
  '18': { industryZh: '貿易百貨', sectorZh: '非必需消費' },
  '20': { industryZh: '其他業', sectorZh: '工業與重電' },
  '21': { industryZh: '化學工業', sectorZh: '原物料' },
  '22': { industryZh: '生技醫療業', sectorZh: '醫療保健' },
  '23': { industryZh: '油電燃氣業', sectorZh: '能源與公用' },
  '24': { industryZh: '半導體業', sectorZh: '科技' },
  '25': { industryZh: '電腦及週邊設備業', sectorZh: '科技' },
  '26': { industryZh: '光電業', sectorZh: '科技' },
  '27': { industryZh: '通信網路業', sectorZh: '通訊服務' },
  '28': { industryZh: '電子零組件業', sectorZh: '科技' },
  '29': { industryZh: '電子通路業', sectorZh: '科技' },
  '30': { industryZh: '資訊服務業', sectorZh: '科技' },
  '31': { industryZh: '其他電子業', sectorZh: '科技' },
  '35': { industryZh: '綠能環保', sectorZh: '能源與公用' },
  '36': { industryZh: '數位雲端', sectorZh: '科技' },
  '37': { industryZh: '運動休閒', sectorZh: '非必需消費' },
  '38': { industryZh: '居家生活', sectorZh: '非必需消費' },
  '91': { industryZh: '存託憑證', sectorZh: 'ETF 指數' },
};

function parseParValueTwd(raw) {
  if (!raw) return 10;
  const str = String(raw);
  const m = str.match(/(\d+(?:\.\d+)?)/);
  if (!m) return 10;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0 || val > 100) return 10;
  // 若為外幣面額（如 USD 0.001），回退採用標準面額 10 元避免估算暴衝
  if (str.includes('美元') || str.includes('USD') || str.includes('港幣') || str.includes('HKD')) {
    return 10;
  }
  return val;
}

/**
 * 自動載入證交所 1,100+ 家上市公司基本資料與官方產業代碼
 */
export async function getTwseCompanyRegistry() {
  if (twseRegistryCache.map && Date.now() < twseRegistryCache.expiresAt) {
    return twseRegistryCache.map;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://openapi.twse.com.tw/v1/opendata/t187ap03_L', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`TWSE t187ap03_L HTTP ${res.status}`);
    const rows = await res.json();
    const map = new Map();

    if (Array.isArray(rows)) {
      for (const r of rows) {
        const code = String(r['公司代號'] || '').trim();
        if (!code) continue;
        const indCode = String(r['產業別'] || '').trim().padStart(2, '0');
        const mapped = TWSE_INDUSTRY_MAP[indCode] || {
          industryZh: '其他業',
          sectorZh: '工業與重電',
        };
        const paidInCapitalTwd = Number(String(r['實收資本額'] || '').replace(/,/g, '')) || 0;
        const parValue = parseParValueTwd(r['普通股每股面額']);
        const sharesEstimate =
          paidInCapitalTwd > 0 && parValue > 0 ? paidInCapitalTwd / parValue : 0;

        map.set(code, {
          code,
          nameZh: String(r['公司簡稱'] || r['公司名稱'] || code).trim(),
          fullNameZh: String(r['公司名稱'] || '').trim(),
          industryCode: indCode,
          industryZh: mapped.industryZh,
          sectorZh: mapped.sectorZh,
          paidInCapitalTwd,
          sharesEstimate,
        });
      }
    }

    if (map.size > 0) {
      twseRegistryCache = {
        map,
        expiresAt: Date.now() + REGISTRY_TTL_MS,
        updatedAt: new Date().toISOString(),
      };
      return map;
    }
  } catch (err) {
    console.warn('TWSE t187ap03_L registry fetch failed, falling back to heuristics:', err.message);
  } finally {
    clearTimeout(timer);
  }

  return twseRegistryCache.map || new Map();
}

let fullTwDirectoryCache = {
  items: null,
  byCode: null,
  otcCodes: new Set(),
  expiresAt: 0,
};

/**
 * 整合全台灣上市 (1,100+) + 上櫃 (900+) + 台股 ETF (250+) 完整中文名稱與代碼名錄，供即時搜尋秒查
 */
export async function getFullTwSearchDirectory() {
  if (fullTwDirectoryCache.items && Date.now() < fullTwDirectoryCache.expiresAt) {
    return fullTwDirectoryCache;
  }

  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
  };

  const fetchSafe = async (url, timeoutMs = 7000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  };

  const [twseReg, tpexRows, dayAllRows] = await Promise.all([
    getTwseCompanyRegistry(),
    fetchSafe('https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O', 7000),
    fetchSafe('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', 7000),
  ]);

  const byCode = new Map();
  const otcCodes = new Set();

  // 1. 證交所上市公司（1,101 家）
  for (const [code, info] of twseReg.entries()) {
    byCode.set(code, {
      code,
      symbol: `TW:${code}`,
      yahooSymbol: `${code}.TW`,
      tvSymbol: `TWSE:${code}`,
      market: 'TW',
      category: 'tw_stock',
      nameZh: info.nameZh,
      fullNameZh: info.fullNameZh || info.nameZh,
      nameEn: code,
      exchangeZh: '台股上市',
      sectorZh: info.sectorZh,
      industryZh: info.industryZh,
      currency: 'TWD',
      isOtc: false,
    });
  }

  // 2. 櫃買中心上櫃公司（903 家）
  for (const r of tpexRows) {
    const code = String(r['SecuritiesCompanyCode'] || '').trim();
    if (!code || byCode.has(code)) continue;
    const indCode = String(r['SecuritiesIndustryCode'] || '').trim().padStart(2, '0');
    const mapped = TWSE_INDUSTRY_MAP[indCode] || {
      industryZh: '上櫃公司',
      sectorZh: '科技',
    };
    const nameZh = String(r['CompanyAbbreviation'] || r['CompanyName'] || code).trim();
    const fullNameZh = String(r['CompanyName'] || nameZh).trim();
    otcCodes.add(code);
    byCode.set(code, {
      code,
      symbol: `TW:${code}`,
      yahooSymbol: `${code}.TWO`,
      tvSymbol: `TPEX:${code}`,
      market: 'TW',
      category: 'tw_stock',
      nameZh,
      fullNameZh,
      nameEn: code,
      exchangeZh: '台股上櫃',
      sectorZh: mapped.sectorZh,
      industryZh: mapped.industryZh,
      currency: 'TWD',
      isOtc: true,
    });
  }

  // 3. 補齊所有台股 ETF 與其餘證交所掛牌標的（0050、00929、00940、006208 等）
  for (const r of dayAllRows) {
    const code = String(r.Code || '').trim();
    if (!code || byCode.has(code)) continue;
    if (!/^\d{4,6}[A-Za-z]?$/.test(code)) continue;
    const nameZh = String(r.Name || code).trim();
    const isEtf = code.startsWith('00');
    byCode.set(code, {
      code,
      symbol: `TW:${code}`,
      yahooSymbol: `${code}.TW`,
      tvSymbol: `TWSE:${code}`,
      market: 'TW',
      category: isEtf ? 'tw_etf' : 'tw_stock',
      nameZh,
      fullNameZh: nameZh,
      nameEn: code,
      exchangeZh: isEtf ? '台股 ETF' : '台股上市',
      sectorZh: isEtf ? 'ETF 指數' : '台股',
      industryZh: isEtf ? '台股 ETF' : '上市股票',
      currency: 'TWD',
      isOtc: false,
    });
  }

  const items = [...byCode.values()];
  if (items.length > 0) {
    fullTwDirectoryCache = {
      items,
      byCode,
      otcCodes,
      expiresAt: Date.now() + REGISTRY_TTL_MS,
    };
  }
  return fullTwDirectoryCache;
}

export function isTpexOtcCode(code) {
  return fullTwDirectoryCache.otcCodes.has(String(code || '').trim());
}

/**
 * 依據證交所官方名錄自動判定台股分類與精算市值（單位：十億新台幣 / Billion TWD）
 */
export function resolveTwClassification(code, nameZh, price, registry, coreOverride) {
  const reg = registry?.get(code);

  // 1. ETF 優先識別
  if (code.startsWith('00')) {
    return {
      sectorZh: 'ETF 指數',
      industryZh: coreOverride?.industryZh || '台股 ETF',
      industryCode: 'ETF',
      marketCapB: coreOverride?.marketCapB ?? null,
      officialClassified: true,
    };
  }

  // 2. 證交所官方 33 產業精準對照
  if (reg) {
    let computedCapB = null;
    if (price > 0 && reg.sharesEstimate > 0) {
      const cap = (price * reg.sharesEstimate) / 1e9;
      if (Number.isFinite(cap) && cap > 0.2 && cap < 150000) {
        computedCapB = Number(cap.toFixed(1));
      }
    }
    return {
      sectorZh: reg.sectorZh,
      industryZh: reg.industryZh,
      industryCode: reg.industryCode,
      marketCapB: coreOverride?.marketCapB ?? computedCapB,
      officialClassified: true,
    };
  }

  // 3. 若無證交所紀錄（例如剛掛牌或暫時斷線），退回核心檔或規則推斷
  if (coreOverride) {
    return {
      sectorZh: coreOverride.sectorZh,
      industryZh: coreOverride.industryZh,
      industryCode: 'CORE',
      marketCapB: coreOverride.marketCapB ?? null,
      officialClassified: false,
    };
  }

  if (code.startsWith('28') || code.startsWith('58')) {
    return { sectorZh: '金融', industryZh: '金融保險', industryCode: '17', marketCapB: null, officialClassified: false };
  }
  if (code.startsWith('26')) {
    return { sectorZh: '航運', industryZh: '航運業', industryCode: '15', marketCapB: null, officialClassified: false };
  }
  if (code.startsWith('25')) {
    return { sectorZh: '營建不動產', industryZh: '建材營造', industryCode: '14', marketCapB: null, officialClassified: false };
  }
  if (code.startsWith('11') || code.startsWith('13') || code.startsWith('14') || code.startsWith('20')) {
    return { sectorZh: '原物料', industryZh: '傳統原物料', industryCode: '00', marketCapB: null, officialClassified: false };
  }
  if (code.startsWith('12')) {
    return { sectorZh: '必需消費', industryZh: '食品工業', industryCode: '02', marketCapB: null, officialClassified: false };
  }
  if (code.startsWith('17') || code.startsWith('41') || code.startsWith('64')) {
    return { sectorZh: '醫療保健', industryZh: '生技醫療業', industryCode: '22', marketCapB: null, officialClassified: false };
  }
  if (nameZh && (nameZh.includes('金') || nameZh.includes('銀') || nameZh.includes('保'))) {
    return { sectorZh: '金融', industryZh: '金融保險', industryCode: '17', marketCapB: null, officialClassified: false };
  }
  return { sectorZh: '科技', industryZh: '其他電子業', industryCode: '31', marketCapB: null, officialClassified: false };
}

// 12 大跨台美股熱門概念板塊（比照 Moomoo Concept Boards，一檔個股可同時歸屬多主題）
export const CONCEPT_BOARDS = [
  {
    id: 'ai-chips',
    nameZh: 'AI 算力與晶片',
    tagZh: 'AI 核心',
    descriptionZh: '涵蓋 AI GPU、ASIC、HBM 記憶體、晶圓代工與先進封測核心晶片大廠。',
    symbols: [
      'US:NVDA', 'US:AMD', 'US:AVGO', 'US:TSM', 'US:MU', 'US:ARM', 'US:QCOM', 'US:INTC', 'US:AMAT', 'US:LRCX', 'US:ASML',
      'TW:2330', 'TW:2454', 'TW:3711', 'TW:2303', 'TW:2379', 'TW:3034', 'TW:3661', 'TW:3443', 'TW:2449', 'TW:6239',
    ],
  },
  {
    id: 'ai-server',
    nameZh: 'AI 伺服器與液冷供應鏈',
    tagZh: '硬體基建',
    descriptionZh: '受惠全球資料中心資本支出擴張的伺服器代工、機櫃滑軌、散熱與電源供應鏈。',
    symbols: [
      'US:NVDA', 'US:ORCL', 'US:ANET', 'US:DELL', 'US:SMCI', 'US:AVGO',
      'TW:2317', 'TW:2382', 'TW:3231', 'TW:2308', 'TW:2059', 'TW:2357', 'TW:2376', 'TW:3017', 'TW:6669', 'TW:2345', 'TW:2301',
    ],
  },
  {
    id: 'nvda-chain',
    nameZh: '輝達 NVIDIA 生態供應鏈',
    tagZh: '明星概念',
    descriptionZh: '輝達 AI 晶片從先進製程、CoWoS 封測、高頻寬記憶體到整機伺服器系統合作夥伴。',
    symbols: [
      'US:NVDA', 'US:TSM', 'US:MU', 'US:AVGO', 'US:ANET', 'US:DELL', 'US:SMCI',
      'TW:2330', 'TW:2317', 'TW:2382', 'TW:3231', 'TW:2308', 'TW:2059', 'TW:3711', 'TW:2376', 'TW:3017', 'TW:6669',
    ],
  },
  {
    id: 'apple-chain',
    nameZh: '蘋果 Apple 概念股',
    tagZh: '消費電子',
    descriptionZh: '蘋果 iPhone、Mac 與邊緣 AI 裝置之晶片、鏡頭、被動元件與組裝核心夥伴。',
    symbols: [
      'US:AAPL', 'US:TSM', 'US:QCOM', 'US:AVGO', 'US:TXN',
      'TW:2330', 'TW:2317', 'TW:3008', 'TW:2308', 'TW:2327', 'TW:4938', 'TW:2313', 'TW:3037', 'TW:2474',
    ],
  },
  {
    id: 'cloud-saas',
    nameZh: '雲端巨頭與 AI 軟體',
    tagZh: '軟體 SaaS',
    descriptionZh: '超大規模雲端服務商（Hyperscalers）、企業級 AI 數據平台、資安與 SaaS 龍頭。',
    symbols: [
      'US:MSFT', 'US:AMZN', 'US:GOOGL', 'US:META', 'US:ORCL', 'US:PLTR', 'US:CRM', 'US:NOW', 'US:ADBE', 'US:PANW', 'US:CRWD', 'US:NFLX',
      'TW:3130', 'TW:2453', 'TW:2427', 'TW:6180',
    ],
  },
  {
    id: 'power-grid',
    nameZh: '重電、核能與 AI 電力',
    tagZh: '能源基建',
    descriptionZh: 'AI 資料中心用電暴增與台灣強韌電網計畫受惠之重電變壓器、核電與公用事業。',
    symbols: [
      'US:CEG', 'US:NEE', 'US:GEV', 'US:ETN', 'US:DUK', 'US:XOM', 'US:CVX',
      'TW:1503', 'TW:1504', 'TW:1513', 'TW:1519', 'TW:1605', 'TW:1609', 'TW:2308', 'TW:3708', 'TW:6806',
    ],
  },
  {
    id: 'ev-autonomous',
    nameZh: '電動車、自駕與機器人',
    tagZh: '智慧移動',
    descriptionZh: '電動車整車、車用晶片、電源系統、工業機器人與自動化控制核心企業。',
    symbols: [
      'US:TSLA', 'US:NVDA', 'US:TXN', 'US:ETN', 'US:HON', 'US:CAT',
      'TW:2308', 'TW:2317', 'TW:1319', 'TW:2207', 'TW:2327', 'TW:2049', 'TW:1590', 'TW:2359',
    ],
  },
  {
    id: 'high-dividend',
    nameZh: '高股息存股精選',
    tagZh: '現金流',
    descriptionZh: '具備高現金殖利率、長期連續配息或高股息 ETF 之穩健收益型標的。',
    symbols: [
      'TW:0056', 'TW:00878', 'TW:00919', 'TW:2603', 'TW:2609', 'TW:2303', 'TW:2891', 'TW:2886', 'TW:2884', 'TW:3034', 'TW:2412', 'TW:1216',
      'US:VZ', 'US:XOM', 'US:CVX', 'US:KO', 'US:JNJ', 'US:PG', 'US:ABBV', 'US:O', 'US:DUK',
    ],
  },
  {
    id: 'financial-giants',
    nameZh: '台美金控與支付巨頭',
    tagZh: '金融防禦',
    descriptionZh: '台灣主力銀行壽險金控、美國大型投行商銀與全球信用卡支付網路。',
    symbols: [
      'TW:2881', 'TW:2882', 'TW:2891', 'TW:2886', 'TW:2884', 'TW:2880', 'TW:2885', 'TW:2892', 'TW:5880', 'TW:2883',
      'US:BRK-B', 'US:JPM', 'US:BAC', 'US:GS', 'US:V', 'US:MA', 'US:BLK',
    ],
  },
  {
    id: 'healthcare-biotech',
    nameZh: '生技醫療與減肥藥',
    tagZh: '防禦成長',
    descriptionZh: 'GLP-1 減重藥領袖、創新製藥、醫療保險與台灣代表性生技新藥企業。',
    symbols: [
      'US:LLY', 'US:UNH', 'US:JNJ', 'US:ABBV', 'US:MRK', 'US:TMO', 'US:ISRG',
      'TW:1707', 'TW:1720', 'TW:6446', 'TW:1795', 'TW:4743', 'TW:6472',
    ],
  },
  {
    id: 'shipping-materials',
    nameZh: '航運與景氣循環原物料',
    tagZh: '景氣循環',
    descriptionZh: '貨櫃散裝航運、航空、鋼鐵、水泥、塑化與銅礦能源等大宗物資循環標的。',
    symbols: [
      'TW:2603', 'TW:2609', 'TW:2615', 'TW:2618', 'TW:2610', 'TW:2002', 'TW:1101', 'TW:1301', 'TW:1303', 'TW:6505',
      'US:XOM', 'US:CVX', 'US:LIN', 'US:FCX', 'US:CAT',
    ],
  },
  {
    id: 'global-etf',
    nameZh: '台美核心指數 ETF',
    tagZh: '資產配置',
    descriptionZh: '一鍵掌握台灣 50、標普 500、那斯達克 100、費城半導體與台灣熱門高息 ETF。',
    symbols: [
      'TW:0050', 'TW:0056', 'TW:00878', 'TW:00919', 'TW:006208', 'TW:00929', 'TW:00713',
      'US:SPY', 'US:QQQ', 'US:SMH',
    ],
  },
];

// 4 大 Moomoo 風格「上／中／下游」產業鏈圖譜（跨台美股一站看懂資金輪動）
export const INDUSTRIAL_CHAINS = [
  {
    id: 'ai-semiconductor-chain',
    nameZh: 'AI 與半導體全產業鏈',
    subtitleZh: '從上游晶片架構與設備 → 中游晶圓代工／封測／關鍵機構 → 下游 AI 伺服器與雲端算力巨頭',
    stages: [
      {
        key: 'upstream',
        labelZh: '上游：IP 架構、晶片設計與半導體設備',
        descriptionZh: '掌握核心算力晶片設計、晶片架構授權與先進微影／蝕刻設備。',
        symbols: ['US:NVDA', 'US:AMD', 'US:AVGO', 'US:ARM', 'US:QCOM', 'US:ASML', 'US:AMAT', 'US:LRCX', 'TW:2454', 'TW:2379', 'TW:3661'],
      },
      {
        key: 'midstream',
        labelZh: '中游：晶圓代工、HBM 記憶體、封測與散熱電源',
        descriptionZh: '將設計藍圖化為量產晶片，並提供液冷散熱、機櫃滑軌與高功率電源。',
        symbols: ['TW:2330', 'US:TSM', 'US:MU', 'TW:3711', 'TW:2303', 'TW:2308', 'TW:2059', 'TW:3017', 'TW:2345', 'US:ANET'],
      },
      {
        key: 'downstream',
        labelZh: '下游：AI 伺服器整機組裝與超大規模雲端應用',
        descriptionZh: '整合 GPU 機櫃出貨給全球資料中心，並透過雲端與企業 AI 軟體變現。',
        symbols: ['TW:2317', 'TW:2382', 'TW:3231', 'TW:6669', 'US:MSFT', 'US:GOOGL', 'US:AMZN', 'US:META', 'US:ORCL', 'US:PLTR'],
      },
    ],
  },
  {
    id: 'power-ev-chain',
    nameZh: '電動車、重電與 AI 電力鏈',
    subtitleZh: '從上游發電與能源供應 → 中游重電變壓器／電源控制／車電元件 → 下游整車與電網營運',
    stages: [
      {
        key: 'upstream',
        labelZh: '上游：能源開採、核能潔淨發電與工業原物料',
        descriptionZh: '提供石油天然氣、核電／綠電基載電力與銅礦特用氣體等基礎資源。',
        symbols: ['US:CEG', 'US:NEE', 'US:XOM', 'US:CVX', 'US:FCX', 'US:LIN', 'TW:6505', 'TW:3708'],
      },
      {
        key: 'midstream',
        labelZh: '中游：重電變壓器、電源管理與車用電子零件',
        descriptionZh: '電網升級核心設備、高壓變壓器、工業馬達與電動車電源／被動元件。',
        symbols: ['TW:1519', 'TW:1503', 'TW:1513', 'TW:1504', 'TW:2308', 'TW:2327', 'US:GEV', 'US:ETN', 'US:TXN'],
      },
      {
        key: 'downstream',
        labelZh: '下游：電動車整車、自動化機器人與公用電力營運',
        descriptionZh: '終端智慧電動車品牌、工廠自動化整合與大型電力公用事業營運商。',
        symbols: ['US:TSLA', 'US:DUK', 'US:CAT', 'US:HON', 'TW:2317', 'TW:1319', 'TW:2207', 'TW:2049'],
      },
    ],
  },
  {
    id: 'consumer-tech-chain',
    nameZh: '消費電子與消費品牌生態鏈',
    subtitleZh: '從上游通訊處理器與感測元件 → 中游光學鏡頭與精密製造 → 下游全球消費品牌與零售通路',
    stages: [
      {
        key: 'upstream',
        labelZh: '上游：行動處理器、網通晶片與數位平台',
        descriptionZh: '驅動智慧手機、AI PC 與全球廣告社群流量的核心晶片與作業系統。',
        symbols: ['US:QCOM', 'US:ARM', 'TW:2454', 'TW:3034', 'TW:2379', 'US:GOOGL', 'US:META'],
      },
      {
        key: 'midstream',
        labelZh: '中游：光學鏡頭、PCB 載板與精密組裝代工',
        descriptionZh: '高階光學鏡頭、精密機構件與全球規模最大的消費電子代工聚落。',
        symbols: ['TW:2330', 'TW:3008', 'TW:2317', 'TW:2357', 'TW:2327', 'TW:4938', 'TW:3037'],
      },
      {
        key: 'downstream',
        labelZh: '下游：終端消費品牌、串流影音與大型零售通路',
        descriptionZh: '直面終端消費者的科技裝置、串流媒體與高護城河民生消費零售巨頭。',
        symbols: ['US:AAPL', 'US:AMZN', 'US:NFLX', 'US:WMT', 'US:COST', 'US:HD', 'US:KO', 'US:PG', 'TW:1216', 'TW:2912'],
      },
    ],
  },
  {
    id: 'finance-income-chain',
    nameZh: '金融體系與高息防禦資產鏈',
    subtitleZh: '從上游大型商銀與公股金控 → 中游壽險、投行與全球支付網路 → 下游不動產 REITs 與高息 ETF',
    stages: [
      {
        key: 'upstream',
        labelZh: '上游：商業銀行、公股金控與穩健電信防禦',
        descriptionZh: '受惠利差收益與內需剛性現金流的銀行主體與電信龍頭。',
        symbols: ['TW:2891', 'TW:2886', 'TW:2884', 'TW:2880', 'TW:2412', 'US:JPM', 'US:BAC', 'US:VZ'],
      },
      {
        key: 'midstream',
        labelZh: '中游：壽險金控、資產管理與國際支付網路',
        descriptionZh: '透過保險浮存金、財富管理與全球刷卡手續費創造複利的高 ROE 金融巨頭。',
        symbols: ['TW:2881', 'TW:2882', 'TW:2885', 'US:BRK-B', 'US:GS', 'US:BLK', 'US:V', 'US:MA'],
      },
      {
        key: 'downstream',
        labelZh: '下游：收息型 REITs 與台美高股息／市值 ETF',
        descriptionZh: '適合長期資產配置與定期領息的不動產信託與指數型 ETF。',
        symbols: ['TW:0056', 'TW:00878', 'TW:00919', 'TW:0050', 'US:O', 'US:PLD', 'US:AMT', 'US:SPY', 'US:QQQ'],
      },
    ],
  },
];

// 反向索引：快速查詢任意 symbol 屬於哪些概念與產業鏈
const SYMBOL_TO_CONCEPTS = new Map();
for (const board of CONCEPT_BOARDS) {
  for (const sym of board.symbols) {
    if (!SYMBOL_TO_CONCEPTS.has(sym)) SYMBOL_TO_CONCEPTS.set(sym, []);
    SYMBOL_TO_CONCEPTS.get(sym).push({ id: board.id, nameZh: board.nameZh });
  }
}

const SYMBOL_TO_CHAINS = new Map();
for (const chain of INDUSTRIAL_CHAINS) {
  for (const stage of chain.stages) {
    for (const sym of stage.symbols) {
      if (!SYMBOL_TO_CHAINS.has(sym)) SYMBOL_TO_CHAINS.set(sym, []);
      SYMBOL_TO_CHAINS.get(sym).push({
        chainId: chain.id,
        chainNameZh: chain.nameZh,
        stageKey: stage.key,
        stageLabelZh: stage.labelZh.split('：')[0],
      });
    }
  }
}

export function getConceptsForSymbol(symbol) {
  return SYMBOL_TO_CONCEPTS.get(symbol) || [];
}

export function getChainsForSymbol(symbol) {
  return SYMBOL_TO_CHAINS.get(symbol) || [];
}
