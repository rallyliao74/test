export type MarketType = 'TW' | 'US' | 'FX';

export interface TechnicalRating {
  code: 'strong_buy' | 'buy' | 'neutral' | 'sell' | 'strong_sell';
  labelZh: string;
  score: number;
  buy?: number;
  neutral?: number;
  sell?: number;
}

export interface InstrumentQuote {
  price: number;
  prevClose: number;
  change: number;
  changePercent: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketState: string;
  updatedAt: string;
  dataSource: 'live' | 'twse' | 'reference';
}

export interface InstrumentOverview {
  symbol: string;
  market: MarketType;
  category: 'index' | 'tw_stock' | 'tw_etf' | 'us_stock' | 'us_etf' | 'fx';
  nameZh: string;
  nameEn: string;
  exchangeZh: string;
  sectorZh: string;
  currency: string;
  tvSymbol: string;
  quote: InstrumentQuote;
  sparkline: number[];
  technicalRating: TechnicalRating;
}

export type CandleTime = string | number;

export interface CandlePoint {
  time: CandleTime;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MovingAverageRow {
  period: number;
  labelZh: string;
  smaValue: number | null;
  smaAction: 'buy' | 'sell' | 'neutral';
  smaActionZh: string;
  emaValue: number | null;
  emaAction: 'buy' | 'sell' | 'neutral';
  emaActionZh: string;
}

export interface OscillatorRow {
  nameZh: string;
  value: number;
  action: 'buy' | 'sell' | 'neutral';
  actionZh: string;
}

export interface PivotRow {
  nameZh: string;
  s3: number | null;
  s2: number | null;
  s1: number | null;
  pivot: number | null;
  r1: number | null;
  r2: number | null;
  r3: number | null;
}

export interface BollingerPoint {
  time: CandleTime;
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  percentB: number;
}

export interface BollingerSummary {
  period: number;
  multiplier: number;
  close: number;
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  percentB: number;
  positionCode: string;
  positionZh: string;
  isSqueeze: boolean;
  squeezeNoteZh: string;
  action: 'buy' | 'sell' | 'neutral';
  actionZh: string;
}

export interface TdSequentialPoint {
  time: CandleTime;
  type: 'up' | 'down';
  count: number;
  close: number;
  high: number;
  low: number;
  completedNine?: boolean;
}

export interface TdSequentialSummary {
  currentType: 'up' | 'down' | 'none';
  currentCount: number;
  visibleOnChart?: boolean;
  completedCount?: number;
  shortTagZh: string;
  statusZh: string;
  action: 'buy' | 'sell' | 'neutral';
  actionZh: string;
  lastNine: {
    type: 'up' | 'down';
    labelZh: string;
    time: CandleTime;
    close: number;
  } | null;
}

export interface IchimokuData {
  tenkan: { time: CandleTime; value: number }[];
  kijun: { time: CandleTime; value: number }[];
  cloud: { time: CandleTime; spanA: number; spanB: number }[];
  summary: {
    tenkan: number | null;
    kijun: number | null;
    spanA: number | null;
    spanB: number | null;
    futureCloudZh: string;
    isBullCloud: boolean;
    positionZh: string;
    tkCrossZh: string;
    action: 'buy' | 'sell' | 'neutral';
    actionZh: string;
  } | null;
}

export interface EmaRibbonData {
  lines: {
    period: number;
    color: string;
    points: { time: CandleTime; value: number }[];
  }[];
  summary: {
    fastPeriod: number;
    slowPeriod: number;
    fastValue: number;
    slowValue: number;
    spreadPct: number;
    bullPairs: number;
    totalPairs: number;
    stateZh: string;
    action: 'buy' | 'sell' | 'neutral';
    actionZh: string;
  } | null;
}

export interface VegasTunnelData {
  ema12: { time: CandleTime; value: number }[];
  tunnel1: { time: CandleTime; ema144: number; ema169: number }[];
  tunnel2: { time: CandleTime; ema576: number; ema676: number }[];
  summary: {
    ema12: number | null;
    ema144: number;
    ema169: number;
    ema576: number | null;
    ema676: number | null;
    isBullTunnel: boolean;
    positionZh: string;
    action: 'buy' | 'sell' | 'neutral';
    actionZh: string;
  } | null;
}

export interface SupertrendData {
  series: { time: CandleTime; value: number; close: number; direction: 1 | -1 }[];
  summary: {
    period: number;
    multiplier: number;
    direction: 1 | -1;
    value: number;
    distancePct: number;
    flipped: boolean;
    statusZh: string;
    action: 'buy' | 'sell' | 'neutral';
    actionZh: string;
  } | null;
}

export interface NxRibbonPoint {
  time: CandleTime;
  a: number;
  b: number;
  a1: number;
  b1: number;
}

export interface NxRibbonSummary {
  a: number;
  b: number;
  a1: number;
  b1: number;
  shortFillActive: boolean;
  longFillActive: boolean;
  blueAboveYellow: boolean;
  warmedUp: boolean;
  arrangementZh: string;
  positionZh: string;
  action: 'buy' | 'sell' | 'neutral';
  actionZh: string;
}

export interface NxRibbonData {
  series: NxRibbonPoint[];
  summary: NxRibbonSummary | null;
}

export interface TechnicalSummary {
  overall: TechnicalRating & { buy: number; neutral: number; sell: number };
  movingAveragesSummary: { code: string; labelZh: string; buy: number; sell: number };
  oscillatorsSummary: {
    code: string;
    labelZh: string;
    buy: number;
    neutral: number;
    sell: number;
  };
  movingAverages: MovingAverageRow[];
  oscillators: OscillatorRow[];
  pivots: {
    classic: PivotRow;
    fibonacci: PivotRow;
    camarilla: PivotRow;
  } | null;
  bollinger?: {
    series: BollingerPoint[];
    summary: BollingerSummary | null;
  };
  tdSequential?: {
    series: TdSequentialPoint[];
    rawSeries?: TdSequentialPoint[];
    summary: TdSequentialSummary | null;
  };
  ichimoku?: IchimokuData;
  emaRibbon?: EmaRibbonData;
  vegasTunnel?: VegasTunnelData;
  supertrend?: SupertrendData;
  nxRibbon?: NxRibbonData;
}

export interface FairValueModelPoint {
  nameZh: string;
  value: number;
}

export interface FairValueEstimate {
  fairValue: number;
  fairValueLow: number;
  fairValueHigh: number;
  fairValueUpsidePct: number;
  fairValueLabelZh: string;
  fairValueUncertaintyZh: string;
  fairValueModelCount: number;
  models: FairValueModelPoint[];
}

export interface HealthBreakdown {
  profitability: number | null;
  value: number | null;
  growth: number | null;
  cashflow: number | null;
  momentum: number | null;
}

export interface FinancialHealthSummary {
  healthScore: number;
  healthLabelZh: string;
  diagnosticZh: string;
  breakdown: HealthBreakdown;
}

export interface ProInsights {
  sectorZh: string;
  pe: number | null;
  pb: number | null;
  peg: number | null;
  divYield: number | null;
  beta: number | null;
  ps: number | null;
  evEbitda: number | null;
  grossMargin: number | null;
  operatingMargin: number | null;
  netMargin: number | null;
  roe: number | null;
  roa: number | null;
  revGrowth: number | null;
  epsGrowth: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  payoutRatio: number | null;
  divStreakYears: number | null;
  hasFullFundamentals: boolean;
  isEtf: boolean;
  fairValue: FairValueEstimate | null;
  health: FinancialHealthSummary | null;
  piotroskiScore: number | null;
}

export interface InstrumentDetail extends InstrumentOverview {
  candles: CandlePoint[];
  technical: TechnicalSummary;
  proInsights?: ProInsights;
  intradayNoteZh?: string;
}

export interface CalendarEvent {
  id: string;
  date: string;
  timeTaipei: string;
  country: 'TW' | 'US';
  countryZh: string;
  type: 'macro' | 'earnings';
  typeZh: string;
  importance: 1 | 2 | 3;
  symbol?: string;
  titleZh: string;
  forecast: string;
  previous: string;
  actual: string;
  impactNote: string;
}

export interface WatchlistItem {
  id: string;
  ownerId: string;
  symbol: string;
  market: string;
  nameZh: string;
  group?: string;
  note?: string;
  createdAt: string;
}

export interface PortfolioHolding {
  id: string;
  ownerId: string;
  symbol: string;
  market: string;
  nameZh: string;
  shares: number;
  avgCost: number;
  currency: 'TWD' | 'USD';
  note?: string;
  updatedAt: string;
}

export interface PriceAlert {
  id: string;
  ownerId: string;
  symbol: string;
  market: string;
  nameZh: string;
  condition: 'above' | 'below';
  targetPrice: number;
  note?: string;
  active: boolean;
  createdAt: string;
}

export interface MarketNote {
  id: string;
  ownerId: string;
  symbol: string;
  title: string;
  content: string;
  sentiment: 'bullish' | 'neutral' | 'bearish';
  eventDate?: string;
  createdAt: string;
}

export interface ScreenerRow {
  symbol: string;
  code: string;
  market: 'TW' | 'US';
  nameZh: string;
  exchangeZh: string;
  sectorZh: string;
  industryZh: string;
  currency: 'TWD' | 'USD';
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCapB: number | null;
  pe: number | null;
  pb: number | null;
  divYield: number | null;
  peg: number | null;
  beta: number | null;
  ps?: number | null;
  evEbitda?: number | null;
  grossMargin?: number | null;
  operatingMargin?: number | null;
  netMargin?: number | null;
  roe?: number | null;
  roa?: number | null;
  revGrowth?: number | null;
  epsGrowth?: number | null;
  debtToEquity?: number | null;
  currentRatio?: number | null;
  payoutRatio?: number | null;
  divStreakYears?: number | null;
  hasFullFundamentals?: boolean;
  fairValue?: number | null;
  fairValueLow?: number | null;
  fairValueHigh?: number | null;
  fairValueUpsidePct?: number | null;
  fairValueLabelZh?: string;
  healthScore?: number | null;
  healthLabelZh?: string;
  healthBreakdown?: HealthBreakdown | null;
  piotroskiScore?: number | null;
  return1w?: number | null;
  return1m: number | null;
  return3m: number | null;
  returnYtd?: number | null;
  return1y?: number | null;
  distFrom52wHighPct: number | null;
  distFrom52wLowPct?: number | null;
  rsi14: number | null;
  tdType?: 'up' | 'down' | 'none';
  tdCount?: number;
  tdTagZh?: string;
  bollPercentB?: number | null;
  bollPositionZh?: string;
  nxBlueAboveYellow?: boolean | null;
  nxActionZh?: string;
  supertrendBull?: boolean | null;
  technicalCode: 'strong_buy' | 'buy' | 'neutral' | 'sell' | 'strong_sell';
  technicalLabelZh: string;
  dataSource: string;
  featuredRank: number;
}

export interface SavedScreener {
  id: string;
  ownerId: string;
  name: string;
  market: 'ALL' | 'TW' | 'US';
  filtersJson: string;
  createdAt: string;
}
