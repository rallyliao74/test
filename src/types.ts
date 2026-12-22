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

export interface CandlePoint {
  time: string;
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
}

export interface InstrumentDetail extends InstrumentOverview {
  candles: CandlePoint[];
  technical: TechnicalSummary;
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
  return1m: number | null;
  return3m: number | null;
  distFrom52wHighPct: number | null;
  rsi14: number | null;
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
