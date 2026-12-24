import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Check,
  Columns,
  Download,
  Filter,
  GitCompareArrows,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedScreener, ScreenerRow } from '../types';
import {
  formatRawNumber,
  formatSigned,
  formatVolume,
  getMoveBadgeClass,
  getMoveTextClass,
  getRatingBadgeClass,
} from '../lib/format';

interface NumRange {
  min: string;
  max: string;
}

const EMPTY_RANGE: NumRange = { min: '', max: '' };

interface ScreenerFilters {
  market: 'ALL' | 'TW' | 'US';
  query: string;
  sector: string;
  exchange: string;
  // Core dropdowns & booleans
  capRange: string;
  techRating: string;
  tdFilter: string;
  bollFilter: string;
  nxFilter: string;
  supertrendFilter: string;
  reversalStage: string;
  near52wHigh: boolean;
  near52wLow: boolean;
  aiSemiOnly: boolean;
  fullFundamentalsOnly: boolean;
  // Investing.com 11-category custom Min/Max ranges
  price: NumRange;
  changePct: NumRange;
  minVolume: string;
  pe: NumRange;
  pb: NumRange;
  peg: NumRange;
  ps: NumRange;
  evEbitda: NumRange;
  fairValueUpside: NumRange;
  healthScore: NumRange;
  piotroski: NumRange;
  grossMargin: NumRange;
  operatingMargin: NumRange;
  netMargin: NumRange;
  divYield: NumRange;
  payoutRatio: NumRange;
  divStreakYears: NumRange;
  revGrowth: NumRange;
  epsGrowth: NumRange;
  return1w: NumRange;
  return1m: NumRange;
  return3m: NumRange;
  returnYtd: NumRange;
  return1y: NumRange;
  beta: NumRange;
  debtToEquity: NumRange;
  currentRatio: NumRange;
  roe: NumRange;
  roa: NumRange;
  rsi14: NumRange;
  reversalScore: NumRange;
}

const DEFAULT_FILTERS: ScreenerFilters = {
  market: 'ALL',
  query: '',
  sector: 'ALL',
  exchange: 'ALL',
  capRange: 'any',
  techRating: 'any',
  tdFilter: 'any',
  bollFilter: 'any',
  nxFilter: 'any',
  supertrendFilter: 'any',
  reversalStage: 'any',
  near52wHigh: false,
  near52wLow: false,
  aiSemiOnly: false,
  fullFundamentalsOnly: false,
  price: { ...EMPTY_RANGE },
  changePct: { ...EMPTY_RANGE },
  minVolume: '',
  pe: { ...EMPTY_RANGE },
  pb: { ...EMPTY_RANGE },
  peg: { ...EMPTY_RANGE },
  ps: { ...EMPTY_RANGE },
  evEbitda: { ...EMPTY_RANGE },
  fairValueUpside: { ...EMPTY_RANGE },
  healthScore: { ...EMPTY_RANGE },
  piotroski: { ...EMPTY_RANGE },
  grossMargin: { ...EMPTY_RANGE },
  operatingMargin: { ...EMPTY_RANGE },
  netMargin: { ...EMPTY_RANGE },
  divYield: { ...EMPTY_RANGE },
  payoutRatio: { ...EMPTY_RANGE },
  divStreakYears: { ...EMPTY_RANGE },
  revGrowth: { ...EMPTY_RANGE },
  epsGrowth: { ...EMPTY_RANGE },
  return1w: { ...EMPTY_RANGE },
  return1m: { ...EMPTY_RANGE },
  return3m: { ...EMPTY_RANGE },
  returnYtd: { ...EMPTY_RANGE },
  return1y: { ...EMPTY_RANGE },
  beta: { ...EMPTY_RANGE },
  debtToEquity: { ...EMPTY_RANGE },
  currentRatio: { ...EMPTY_RANGE },
  roe: { ...EMPTY_RANGE },
  roa: { ...EMPTY_RANGE },
  rsi14: { ...EMPTY_RANGE },
  reversalScore: { ...EMPTY_RANGE },
};

interface PresetDef {
  id: string;
  label: string;
  badge: string;
  viewTab?: ViewTab;
  sortKey?: SortKey;
  apply: Partial<ScreenerFilters>;
}

const PRESETS: PresetDef[] = [
  {
    id: 'reversal_opportunity',
    label: '錯殺反轉起漲 (QCOM公式)',
    badge: '≥65分 · 左側卡位',
    viewTab: 'technical',
    sortKey: 'reversalScore',
    apply: { reversalScore: { min: '65', max: '' } },
  },
  {
    id: 'reversal_breakout',
    label: '錯殺主升突破',
    badge: '≥80分 · 放量起飛',
    viewTab: 'technical',
    sortKey: 'reversalScore',
    apply: { reversalScore: { min: '80', max: '' } },
  },
  {
    id: 'nx_golden_imminent',
    label: 'NX 藍帶準備穿黃帶',
    badge: '金叉醞釀 · 空翻多',
    viewTab: 'technical',
    sortKey: 'reversalScore',
    apply: { nxFilter: 'golden_imminent' },
  },
  {
    id: 'nx_imminent_or_crossed',
    label: 'NX 金叉醞釀＋剛上穿',
    badge: '起漲全收錄',
    viewTab: 'technical',
    sortKey: 'reversalScore',
    apply: { nxFilter: 'imminent_or_crossed' },
  },
  {
    id: 'piotroski_picks',
    label: 'Piotroski 強健選股',
    badge: 'F-Score ≥ 7',
    viewTab: 'insights',
    apply: { piotroski: { min: '7', max: '' }, healthScore: { min: '3.5', max: '' } },
  },
  {
    id: 'blue_chip_bargains',
    label: '藍籌折價精選',
    badge: '公允折價 + 健康',
    viewTab: 'insights',
    apply: {
      fairValueUpside: { min: '8', max: '' },
      healthScore: { min: '3.5', max: '' },
      roe: { min: '12', max: '' },
    },
  },
  {
    id: 'garp_growth',
    label: 'GARP 合理價成長',
    badge: 'PEG ≤ 1.3 · 成長',
    viewTab: 'growth',
    apply: {
      peg: { min: '0.1', max: '1.3' },
      epsGrowth: { min: '15', max: '' },
      roe: { min: '14', max: '' },
    },
  },
  {
    id: 'safe_high_yield',
    label: '高息安全護城河',
    badge: '殖利率≥4% · 連配≥10年',
    viewTab: 'valuation',
    apply: {
      divYield: { min: '4', max: '' },
      divStreakYears: { min: '10', max: '' },
      payoutRatio: { min: '', max: '85' },
    },
  },
  {
    id: 'nx_bull',
    label: 'NX 藍在黃上多頭',
    badge: 'NX 梯子',
    viewTab: 'technical',
    apply: { nxFilter: 'blue_above' },
  },
  {
    id: 'td_turn',
    label: '神奇九轉 6–9 轉折',
    badge: 'TD9',
    viewTab: 'technical',
    apply: { tdFilter: 'high_turn' },
  },
  {
    id: 'boll_low',
    label: '布林下軌超賣觀察',
    badge: 'BOLL ≤ 20%',
    viewTab: 'technical',
    apply: { bollFilter: 'near_lower' },
  },
  {
    id: 'low_beta_defensive',
    label: '低波動防禦強體質',
    badge: 'Beta ≤ 0.85',
    viewTab: 'risk',
    apply: { beta: { min: '', max: '0.85' }, healthScore: { min: '3.2', max: '' } },
  },
  {
    id: 'value_low_pe',
    label: '低本益比價值股',
    badge: 'P/E ≤ 15',
    viewTab: 'valuation',
    apply: { pe: { min: '0.1', max: '15' }, pb: { min: '0.1', max: '2' } },
  },
  {
    id: 'strong_buy',
    label: '技術面強力買進',
    badge: '多頭共振',
    viewTab: 'technical',
    apply: { techRating: 'strong_buy' },
  },
  {
    id: 'near_high',
    label: '近 52 週高點突破',
    badge: '強勢突破',
    viewTab: 'returns',
    apply: { near52wHigh: true },
  },
  {
    id: 'ai_semi',
    label: 'AI 與半導體核心',
    badge: '熱門主題',
    viewTab: 'insights',
    apply: { aiSemiOnly: true },
  },
];

type FilterTab =
  | 'popular'
  | 'price'
  | 'valuation'
  | 'financials'
  | 'dividends'
  | 'growth'
  | 'returns'
  | 'risk'
  | 'efficiency'
  | 'technical'
  | 'profile';

type ViewTab =
  | 'overview'
  | 'insights'
  | 'valuation'
  | 'returns'
  | 'technical'
  | 'financials'
  | 'growth'
  | 'risk'
  | 'custom';

type SortKey =
  | 'marketCapB'
  | 'price'
  | 'changePercent'
  | 'pe'
  | 'pb'
  | 'divYield'
  | 'peg'
  | 'ps'
  | 'evEbitda'
  | 'fairValueUpsidePct'
  | 'healthScore'
  | 'piotroskiScore'
  | 'grossMargin'
  | 'operatingMargin'
  | 'netMargin'
  | 'roe'
  | 'roa'
  | 'revGrowth'
  | 'epsGrowth'
  | 'debtToEquity'
  | 'currentRatio'
  | 'payoutRatio'
  | 'divStreakYears'
  | 'beta'
  | 'volume'
  | 'return1w'
  | 'return1m'
  | 'return3m'
  | 'returnYtd'
  | 'return1y'
  | 'rsi14'
  | 'reversalScore';

interface CustomColDef {
  id: string;
  label: string;
  sortKey?: SortKey;
  render: (r: ScreenerRow, redUp: boolean) => React.ReactNode;
}

const CUSTOM_COLS_STORAGE_KEY = 'investing_twus_screener_custom_cols_v1';
const DEFAULT_CUSTOM_COLS = [
  'fairValueUpsidePct',
  'healthScore',
  'piotroskiScore',
  'pe',
  'roe',
  'grossMargin',
  'nxActionZh',
  'tdTagZh',
];

interface ScreenerViewProps {
  redUp: boolean;
  watchedSet: Set<string>;
  savedScreeners: SavedScreener[];
  availableGroups: string[];
  isSignedIn: boolean;
  onSelectInstrument: (symbol: string) => void;
  onToggleWatchlist: (item: {
    symbol: string;
    market: string;
    nameZh: string;
    group?: string;
  }) => Promise<void>;
  onBatchAddWatchlist: (
    items: { symbol: string; market: string; nameZh: string }[],
    group: string
  ) => Promise<void>;
  onSaveScreener: (payload: {
    name: string;
    market: 'ALL' | 'TW' | 'US';
    filtersJson: string;
  }) => Promise<void>;
  onDeleteScreener: (id: string) => Promise<void>;
}

function formatCap(capB: number | null, currency: 'TWD' | 'USD'): string {
  if (capB === null || capB === undefined) return '—';
  if (currency === 'TWD') {
    if (capB >= 1000) return `NT$${(capB / 1000).toFixed(2)}兆`;
    return `NT$${capB.toFixed(0)}億`;
  }
  if (capB >= 1000) return `$${(capB / 1000).toFixed(2)}T`;
  return `$${capB.toFixed(0)}B`;
}

function renderReversalBadge(r: ScreenerRow): React.ReactNode {
  if (r.reversalScore === null || r.reversalScore === undefined) {
    return <span className="text-slate-600">—</span>;
  }
  const sc = r.reversalScore;
  const bd = r.reversalBreakdown;
  const tipParts: string[] = [];
  if (bd) {
    tipParts.push(
      `錯殺出清 ${bd.flush}/25 · 估值體質 ${bd.value}/30 · 築底NX ${bd.structure}/30 · 動能點火 ${bd.ignition}/15`
    );
  }
  if (r.reversalStopAnchor) {
    tipParts.push(`防守錨點(近25日低): ${formatRawNumber(r.reversalStopAnchor)}`);
  }
  if (r.reversalTags && r.reversalTags.length > 0) {
    tipParts.push(`亮點: ${r.reversalTags.join(' / ')}`);
  }

  const badgeCls =
    sc >= 80
      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 font-bold'
      : sc >= 65
        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-bold'
        : sc >= 50
          ? 'bg-sky-500/15 border-sky-400/40 text-sky-200 font-semibold'
          : 'bg-slate-800/70 border-slate-700 text-slate-400';

  return (
    <div className="inline-flex flex-col items-end gap-0.5" title={tipParts.join('\n')}>
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-mono ${badgeCls}`}>
        <span>{sc}</span>
        <span className="font-sans text-[10px]">{r.reversalStageZh}</span>
      </span>
      {sc >= 50 && (r.reversalStopAnchor || (r.reversalTags && r.reversalTags.length > 0)) && (
        <span className="text-[10px] text-slate-400 font-sans truncate max-w-[135px]">
          {r.reversalTags?.[0] || ''}
          {r.reversalStopAnchor ? `${r.reversalTags?.[0] ? ' · ' : ''}守 ${formatRawNumber(r.reversalStopAnchor)}` : ''}
        </span>
      )}
    </div>
  );
}

function matchNumRange(val: number | null | undefined, range: NumRange): boolean {
  const hasMin = range.min.trim() !== '';
  const hasMax = range.max.trim() !== '';
  if (!hasMin && !hasMax) return true;
  if (val === null || val === undefined || Number.isNaN(val)) return false;
  if (hasMin) {
    const mn = Number(range.min);
    if (Number.isFinite(mn) && val < mn) return false;
  }
  if (hasMax) {
    const mx = Number(range.max);
    if (Number.isFinite(mx) && val > mx) return false;
  }
  return true;
}

function isRangeActive(r: NumRange): boolean {
  return r.min.trim() !== '' || r.max.trim() !== '';
}

function formatRangeChip(label: string, r: NumRange, suffix = ''): string {
  const mn = r.min.trim();
  const mx = r.max.trim();
  if (mn && mx) return `${label}: ${mn}～${mx}${suffix}`;
  if (mn) return `${label} ≥ ${mn}${suffix}`;
  return `${label} ≤ ${mx}${suffix}`;
}

interface RangeInputProps {
  label: string;
  range: NumRange;
  unit?: string;
  quickPresets?: { label: string; min: string; max: string }[];
  onChange: (next: NumRange) => void;
}

const RangeInputBox: React.FC<RangeInputProps> = ({
  label,
  range,
  unit = '',
  quickPresets,
  onChange,
}) => {
  const active = isRangeActive(range);
  return (
    <div
      className={`p-2.5 rounded-lg border transition-colors ${
        active ? 'border-amber-500/60 bg-amber-500/5' : 'border-slate-800 bg-slate-950/60'
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1.5">
        <span className="text-[11px] font-medium text-slate-300">
          {label}
          {unit ? <span className="text-slate-500 ml-0.5">({unit})</span> : null}
        </span>
        {active && (
          <button
            onClick={() => onChange({ min: '', max: '' })}
            className="text-[10px] text-slate-400 hover:text-amber-300"
          >
            清除
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <input
          type="number"
          step="any"
          value={range.min}
          onChange={(e) => onChange({ ...range, min: e.target.value })}
          placeholder="最小"
          className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700/90 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
        />
        <input
          type="number"
          step="any"
          value={range.max}
          onChange={(e) => onChange({ ...range, max: e.target.value })}
          placeholder="最大"
          className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700/90 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
        />
      </div>
      {quickPresets && quickPresets.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {quickPresets.map((qp) => {
            const isSel = range.min === qp.min && range.max === qp.max;
            return (
              <button
                key={qp.label}
                type="button"
                onClick={() =>
                  onChange(isSel ? { min: '', max: '' } : { min: qp.min, max: qp.max })
                }
                className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                  isSel
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {qp.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ScreenerView: React.FC<ScreenerViewProps> = ({
  redUp,
  watchedSet,
  savedScreeners,
  availableGroups,
  isSignedIn,
  onSelectInstrument,
  onToggleWatchlist,
  onBatchAddWatchlist,
  onSaveScreener,
  onDeleteScreener,
}) => {
  const [rows, setRows] = useState<ScreenerRow[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [exchanges, setExchanges] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_FILTERS);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('popular');
  const [viewTab, setViewTab] = useState<ViewTab>('insights');
  const [sortKey, setSortKey] = useState<SortKey>('marketCapB');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState(50);

  // Custom columns (persisted in localStorage)
  const [customCols, setCustomCols] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(CUSTOM_COLS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CUSTOM_COLS;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_COLS_STORAGE_KEY, JSON.stringify(customCols));
    } catch {
      // ignore
    }
  }, [customCols]);

  // Batch watchlist & Peer Comparison selection
  const [selectedSymbols, setSelectedSymbols] = useState<Set<string>>(new Set());
  const [batchGroup, setBatchGroup] = useState('核心持股');
  const [batchAdding, setBatchAdding] = useState(false);
  const [peerModalOpen, setPeerModalOpen] = useState(false);

  // Save screener UI
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [screenerName, setScreenerName] = useState('');
  const [savingScreener, setSavingScreener] = useState(false);
  const [myScreenersOpen, setMyScreenersOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch('/api/screener')
      .then(async (res) => {
        if (!res.ok) throw new Error('無法載入股票篩選器資料');
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setRows(data.rows || []);
          setSectors(data.sectors || []);
          setExchanges(data.exchanges || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '載入失敗');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateFilter = <K extends keyof ScreenerFilters>(key: K, value: ScreenerFilters[K]) => {
    setActivePreset(null);
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPageSize(50);
  };

  const applyPreset = (preset: PresetDef) => {
    if (activePreset === preset.id) {
      setActivePreset(null);
      setFilters((prev) => ({ ...DEFAULT_FILTERS, market: prev.market }));
      return;
    }
    setActivePreset(preset.id);
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      market: prev.market,
      ...preset.apply,
    }));
    if (preset.viewTab) setViewTab(preset.viewTab);
    if (preset.sortKey) {
      setSortKey(preset.sortKey);
      setSortDir('desc');
    }
    setPageSize(50);
  };

  const resetAll = () => {
    setActivePreset(null);
    setFilters(DEFAULT_FILTERS);
    setPageSize(50);
  };

  // Build removable Applied Filters Chips (Investing.com parity)
  const appliedChips = useMemo(() => {
    const chips: { id: string; label: string; clear: () => void }[] = [];
    if (filters.sector !== 'ALL') {
      chips.push({ id: 'sector', label: `板塊: ${filters.sector}`, clear: () => updateFilter('sector', 'ALL') });
    }
    if (filters.exchange !== 'ALL') {
      chips.push({ id: 'exchange', label: `交易所: ${filters.exchange}`, clear: () => updateFilter('exchange', 'ALL') });
    }
    if (filters.capRange !== 'any') {
      const map: Record<string, string> = { mega: '超大型(≥100B)', large: '大型(≥10B)', mid: '中型(1–10B)', small: '小型(<1B)' };
      chips.push({ id: 'capRange', label: `市值: ${map[filters.capRange] || filters.capRange}`, clear: () => updateFilter('capRange', 'any') });
    }
    if (filters.techRating !== 'any') {
      chips.push({ id: 'techRating', label: `技術總評: ${filters.techRating}`, clear: () => updateFilter('techRating', 'any') });
    }
    if (filters.tdFilter !== 'any') {
      chips.push({ id: 'tdFilter', label: `神奇九轉: ${filters.tdFilter}`, clear: () => updateFilter('tdFilter', 'any') });
    }
    if (filters.bollFilter !== 'any') {
      chips.push({ id: 'bollFilter', label: `布林通道: ${filters.bollFilter}`, clear: () => updateFilter('bollFilter', 'any') });
    }
    if (filters.nxFilter !== 'any') {
      const m: Record<string, string> = {
        golden_imminent: '藍帶向上準備穿過黃帶',
        just_crossed_up: '藍帶剛上穿黃帶（近5日）',
        imminent_or_crossed: '藍帶準備上穿＋剛上穿黃帶',
        blue_above: '藍在黃上多頭',
        blue_below: '藍在黃下空頭',
        pullback: '回踩梯子支撐',
      };
      chips.push({ id: 'nxFilter', label: `NX 梯子: ${m[filters.nxFilter] || filters.nxFilter}`, clear: () => updateFilter('nxFilter', 'any') });
    }
    if (filters.supertrendFilter !== 'any') {
      chips.push({
        id: 'supertrendFilter',
        label: `超級趨勢: ${filters.supertrendFilter === 'bull' ? '多頭綠帶' : '空頭紅帶'}`,
        clear: () => updateFilter('supertrendFilter', 'any'),
      });
    }
    if (filters.reversalStage !== 'any') {
      const rm: Record<string, string> = {
        breakout: '主升起漲 (≥80分)',
        accumulate_plus: '左側卡位以上 (≥65分)',
        accumulate: '左側卡位 (65–79分)',
        watch_plus: '築底觀察以上 (≥50分)',
      };
      chips.push({
        id: 'reversalStage',
        label: `錯殺反轉階段: ${rm[filters.reversalStage] || filters.reversalStage}`,
        clear: () => updateFilter('reversalStage', 'any'),
      });
    }
    if (filters.near52wHigh) {
      chips.push({ id: 'near52wHigh', label: '距 52 週高點 8% 內', clear: () => updateFilter('near52wHigh', false) });
    }
    if (filters.near52wLow) {
      chips.push({ id: 'near52wLow', label: '距 52 週低點 12% 內', clear: () => updateFilter('near52wLow', false) });
    }
    if (filters.aiSemiOnly) {
      chips.push({ id: 'aiSemiOnly', label: 'AI／半導體主題', clear: () => updateFilter('aiSemiOnly', false) });
    }
    if (filters.fullFundamentalsOnly) {
      chips.push({ id: 'fullFund', label: '僅顯示完整財報核心股', clear: () => updateFilter('fullFundamentalsOnly', false) });
    }
    if (filters.minVolume.trim()) {
      chips.push({ id: 'minVolume', label: `成交量 ≥ ${filters.minVolume}萬`, clear: () => updateFilter('minVolume', '') });
    }

    const rangeEntries: [keyof ScreenerFilters, string, string][] = [
      ['price', '股價', ''],
      ['changePct', '日漲跌', '%'],
      ['pe', 'P/E', ''],
      ['pb', 'P/B', ''],
      ['peg', 'PEG', ''],
      ['ps', 'P/S', ''],
      ['evEbitda', 'EV/EBITDA', ''],
      ['fairValueUpside', '公允空間', '%'],
      ['healthScore', '健康分', '/5'],
      ['piotroski', 'F-Score', '/9'],
      ['grossMargin', '毛利率', '%'],
      ['operatingMargin', '營益率', '%'],
      ['netMargin', '淨利率', '%'],
      ['divYield', '殖利率', '%'],
      ['payoutRatio', '配息率', '%'],
      ['divStreakYears', '連配年數', '年'],
      ['revGrowth', '營收成長', '%'],
      ['epsGrowth', 'EPS成長', '%'],
      ['return1w', '1週報酬', '%'],
      ['return1m', '1月報酬', '%'],
      ['return3m', '3月報酬', '%'],
      ['returnYtd', 'YTD報酬', '%'],
      ['return1y', '1年報酬', '%'],
      ['beta', 'Beta', ''],
      ['debtToEquity', '負債比D/E', '%'],
      ['currentRatio', '流動比', ''],
      ['roe', 'ROE', '%'],
      ['roa', 'ROA', '%'],
      ['rsi14', 'RSI(14)', ''],
      ['reversalScore', '錯殺反轉評分', '分'],
    ];

    for (const [key, label, suffix] of rangeEntries) {
      const val = filters[key] as NumRange;
      if (isRangeActive(val)) {
        chips.push({
          id: String(key),
          label: formatRangeChip(label, val, suffix),
          clear: () => updateFilter(key, { min: '', max: '' } as any),
        });
      }
    }

    return chips;
  }, [filters]);

  const filteredRows = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    const minVolNum = filters.minVolume.trim() ? Number(filters.minVolume) * 10000 : null;

    return rows.filter((r) => {
      if (filters.market !== 'ALL' && r.market !== filters.market) return false;
      if (q) {
        const hit =
          r.code.toLowerCase().includes(q) ||
          r.nameZh.toLowerCase().includes(q) ||
          r.sectorZh.toLowerCase().includes(q) ||
          r.industryZh.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (filters.sector !== 'ALL' && r.sectorZh !== filters.sector) return false;
      if (filters.exchange !== 'ALL' && r.exchangeZh !== filters.exchange) return false;
      if (filters.fullFundamentalsOnly && !r.hasFullFundamentals) return false;

      if (filters.aiSemiOnly) {
        const txt = `${r.industryZh} ${r.nameZh}`.toLowerCase();
        if (
          !txt.includes('半導體') &&
          !txt.includes('ai') &&
          !txt.includes('晶圓') &&
          !txt.includes('ic') &&
          !txt.includes('伺服器') &&
          !txt.includes('晶片')
        ) {
          return false;
        }
      }

      if (filters.capRange !== 'any') {
        if (r.marketCapB === null) return false;
        const capUsdB = r.currency === 'TWD' ? r.marketCapB / 32 : r.marketCapB;
        if (filters.capRange === 'mega' && capUsdB < 100) return false;
        if (filters.capRange === 'large' && capUsdB < 10) return false;
        if (filters.capRange === 'mid' && (capUsdB < 1 || capUsdB >= 10)) return false;
        if (filters.capRange === 'small' && capUsdB >= 1) return false;
      }

      if (minVolNum !== null && Number.isFinite(minVolNum) && r.volume < minVolNum) return false;

      // Numeric Min/Max filters across all 11 Investing.com categories
      if (!matchNumRange(r.price, filters.price)) return false;
      if (!matchNumRange(r.changePercent, filters.changePct)) return false;
      if (!matchNumRange(r.pe, filters.pe)) return false;
      if (!matchNumRange(r.pb, filters.pb)) return false;
      if (!matchNumRange(r.peg, filters.peg)) return false;
      if (!matchNumRange(r.ps, filters.ps)) return false;
      if (!matchNumRange(r.evEbitda, filters.evEbitda)) return false;
      if (!matchNumRange(r.fairValueUpsidePct, filters.fairValueUpside)) return false;
      if (!matchNumRange(r.healthScore, filters.healthScore)) return false;
      if (!matchNumRange(r.piotroskiScore, filters.piotroski)) return false;
      if (!matchNumRange(r.grossMargin, filters.grossMargin)) return false;
      if (!matchNumRange(r.operatingMargin, filters.operatingMargin)) return false;
      if (!matchNumRange(r.netMargin, filters.netMargin)) return false;
      if (!matchNumRange(r.divYield, filters.divYield)) return false;
      if (!matchNumRange(r.payoutRatio, filters.payoutRatio)) return false;
      if (!matchNumRange(r.divStreakYears, filters.divStreakYears)) return false;
      if (!matchNumRange(r.revGrowth, filters.revGrowth)) return false;
      if (!matchNumRange(r.epsGrowth, filters.epsGrowth)) return false;
      if (!matchNumRange(r.return1w, filters.return1w)) return false;
      if (!matchNumRange(r.return1m, filters.return1m)) return false;
      if (!matchNumRange(r.return3m, filters.return3m)) return false;
      if (!matchNumRange(r.returnYtd, filters.returnYtd)) return false;
      if (!matchNumRange(r.return1y, filters.return1y)) return false;
      if (!matchNumRange(r.beta, filters.beta)) return false;
      if (!matchNumRange(r.debtToEquity, filters.debtToEquity)) return false;
      if (!matchNumRange(r.currentRatio, filters.currentRatio)) return false;
      if (!matchNumRange(r.roe, filters.roe)) return false;
      if (!matchNumRange(r.roa, filters.roa)) return false;
      if (!matchNumRange(r.rsi14, filters.rsi14)) return false;
      if (!matchNumRange(r.reversalScore, filters.reversalScore)) return false;

      if (filters.near52wHigh) {
        if (r.distFrom52wHighPct === null || r.distFrom52wHighPct < -8) return false;
      }
      if (filters.near52wLow) {
        if (r.distFrom52wLowPct === null || r.distFrom52wLowPct === undefined || r.distFrom52wLowPct > 12) {
          return false;
        }
      }

      if (filters.techRating !== 'any') {
        if (filters.techRating === 'strong_buy' && r.technicalCode !== 'strong_buy') return false;
        if (
          filters.techRating === 'buy_or_strong' &&
          r.technicalCode !== 'buy' &&
          r.technicalCode !== 'strong_buy'
        ) {
          return false;
        }
        if (
          filters.techRating === 'sell_or_strong' &&
          r.technicalCode !== 'sell' &&
          r.technicalCode !== 'strong_sell'
        ) {
          return false;
        }
      }

      if (filters.tdFilter !== 'any') {
        const tdCount = r.tdCount ?? 0;
        const tdType = r.tdType ?? 'none';
        if (filters.tdFilter === 'high_turn' && tdCount < 6) return false;
        if (filters.tdFilter === 'up_high' && (tdType !== 'up' || tdCount < 7)) return false;
        if (filters.tdFilter === 'down_low' && (tdType !== 'down' || tdCount < 7)) return false;
        if (filters.tdFilter === 'exact_9' && tdCount !== 9) return false;
      }

      if (filters.bollFilter !== 'any') {
        if (r.bollPercentB === null || r.bollPercentB === undefined) return false;
        if (filters.bollFilter === 'near_lower' && r.bollPercentB > 20) return false;
        if (filters.bollFilter === 'near_upper' && r.bollPercentB < 80) return false;
        if (filters.bollFilter === 'above_mid' && r.bollPercentB < 50) return false;
        if (filters.bollFilter === 'below_mid' && r.bollPercentB >= 50) return false;
      }

      if (filters.nxFilter !== 'any') {
        if (filters.nxFilter === 'golden_imminent' && r.nxCrossState !== 'golden_imminent') return false;
        if (filters.nxFilter === 'just_crossed_up' && r.nxCrossState !== 'just_crossed_up') return false;
        if (
          filters.nxFilter === 'imminent_or_crossed' &&
          r.nxCrossState !== 'golden_imminent' &&
          r.nxCrossState !== 'just_crossed_up'
        ) {
          return false;
        }
        if (filters.nxFilter === 'blue_above' && r.nxBlueAboveYellow !== true) return false;
        if (filters.nxFilter === 'blue_below' && r.nxBlueAboveYellow !== false) return false;
        if (filters.nxFilter === 'pullback' && r.nxActionZh !== '回踩梯子支撐') return false;
      }

      if (filters.supertrendFilter !== 'any') {
        if (filters.supertrendFilter === 'bull' && r.supertrendBull !== true) return false;
        if (filters.supertrendFilter === 'bear' && r.supertrendBull !== false) return false;
      }

      if (filters.reversalStage !== 'any') {
        const sc = r.reversalScore ?? -1;
        if (filters.reversalStage === 'breakout' && sc < 80) return false;
        if (filters.reversalStage === 'accumulate_plus' && sc < 65) return false;
        if (filters.reversalStage === 'accumulate' && (sc < 65 || sc >= 80)) return false;
        if (filters.reversalStage === 'watch_plus' && sc < 50) return false;
      }

      return true;
    });
  }, [rows, filters]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if ((av === null || av === undefined) && (bv === null || bv === undefined)) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const diff = Number(av) - Number(bv);
      return sortDir === 'asc' ? diff : -diff;
    });
    return copy;
  }, [filteredRows, sortKey, sortDir]);

  const visibleRows = sortedRows.slice(0, pageSize);

  const selectedRowsForCompare = useMemo(
    () => rows.filter((r) => selectedSymbols.has(r.symbol)).slice(0, 4),
    [rows, selectedSymbols]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const toggleSelectRow = (symbol: string) => {
    setSelectedSymbols((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  };

  const handleBatchAdd = async () => {
    if (selectedSymbols.size === 0) return;
    const targets = rows
      .filter((r) => selectedSymbols.has(r.symbol))
      .map((r) => ({ symbol: r.symbol, market: r.market, nameZh: r.nameZh }));
    setBatchAdding(true);
    try {
      await onBatchAddWatchlist(targets, batchGroup);
      setSelectedSymbols(new Set());
    } finally {
      setBatchAdding(false);
    }
  };

  const handleSaveCurrentScreener = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenerName.trim()) return;
    setSavingScreener(true);
    try {
      await onSaveScreener({
        name: screenerName.trim().slice(0, 80),
        market: filters.market,
        filtersJson: JSON.stringify(filters).slice(0, 2000),
      });
      setScreenerName('');
      setSaveDialogOpen(false);
    } finally {
      setSavingScreener(false);
    }
  };

  const handleLoadSavedScreener = (s: SavedScreener) => {
    try {
      const parsed = JSON.parse(s.filtersJson);
      setFilters({ ...DEFAULT_FILTERS, ...parsed });
      setActivePreset(null);
      setMyScreenersOpen(false);
    } catch {
      // ignore malformed JSON
    }
  };

  const exportCsv = () => {
    const header =
      '代碼,名稱,市場,板塊,最新價,日漲跌(%),公允價,公允空間(%),健康分,F-Score,P/E,P/B,PEG,殖利率(%),毛利率(%),ROE(%),營收成長(%),負債比(%),NX梯子,神奇九轉,技術總評\n';
    const body = sortedRows
      .map(
        (r) =>
          `${r.code},"${r.nameZh}",${r.market},"${r.sectorZh}",${r.price},${r.changePercent},${r.fairValue ?? ''},${r.fairValueUpsidePct ?? ''},${r.healthScore ?? ''},${r.piotroskiScore ?? ''},${r.pe ?? ''},${r.pb ?? ''},${r.peg ?? ''},${r.divYield ?? ''},${r.grossMargin ?? ''},${r.roe ?? ''},${r.revGrowth ?? ''},${r.debtToEquity ?? ''},"${r.nxActionZh ?? ''}","${r.tdTagZh ?? ''}","${r.technicalLabelZh}"`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pro_stock_screener_${filters.market.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const CUSTOM_COL_CATALOG: CustomColDef[] = [
    {
      id: 'fairValueUpsidePct',
      label: '公允空間%',
      sortKey: 'fairValueUpsidePct',
      render: (r) =>
        r.fairValueUpsidePct !== null && r.fairValueUpsidePct !== undefined ? (
          <span
            className={`font-semibold ${
              r.fairValueUpsidePct >= 5
                ? 'text-emerald-300'
                : r.fairValueUpsidePct <= -5
                  ? 'text-rose-300'
                  : 'text-amber-300'
            }`}
          >
            {formatSigned(r.fairValueUpsidePct)}%
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'healthScore',
      label: '健康分',
      sortKey: 'healthScore',
      render: (r) =>
        r.healthScore ? (
          <span
            className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${
              r.healthScore >= 4
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : r.healthScore >= 3.2
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {r.healthScore.toFixed(1)} {r.healthLabelZh}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'piotroskiScore',
      label: 'F-Score',
      sortKey: 'piotroskiScore',
      render: (r) =>
        r.piotroskiScore !== null && r.piotroskiScore !== undefined ? `${r.piotroskiScore}/9` : '—',
    },
    { id: 'pe', label: 'P/E', sortKey: 'pe', render: (r) => (r.pe !== null ? r.pe.toFixed(1) : '—') },
    { id: 'pb', label: 'P/B', sortKey: 'pb', render: (r) => (r.pb !== null ? r.pb.toFixed(2) : '—') },
    { id: 'peg', label: 'PEG', sortKey: 'peg', render: (r) => (r.peg !== null ? r.peg.toFixed(2) : '—') },
    {
      id: 'divYield',
      label: '殖利率%',
      sortKey: 'divYield',
      render: (r) => (r.divYield !== null ? `${r.divYield.toFixed(2)}%` : '—'),
    },
    {
      id: 'roe',
      label: 'ROE%',
      sortKey: 'roe',
      render: (r) => (r.roe !== null && r.roe !== undefined ? `${r.roe.toFixed(1)}%` : '—'),
    },
    {
      id: 'grossMargin',
      label: '毛利率%',
      sortKey: 'grossMargin',
      render: (r) =>
        r.grossMargin !== null && r.grossMargin !== undefined ? `${r.grossMargin.toFixed(1)}%` : '—',
    },
    {
      id: 'revGrowth',
      label: '營收成長%',
      sortKey: 'revGrowth',
      render: (r) =>
        r.revGrowth !== null && r.revGrowth !== undefined ? `${formatSigned(r.revGrowth)}%` : '—',
    },
    {
      id: 'debtToEquity',
      label: '負債比%',
      sortKey: 'debtToEquity',
      render: (r) =>
        r.debtToEquity !== null && r.debtToEquity !== undefined ? `${r.debtToEquity.toFixed(0)}%` : '—',
    },
    {
      id: 'return1m',
      label: '1月報酬',
      sortKey: 'return1m',
      render: (r, ru) =>
        r.return1m !== null ? (
          <span className={getMoveTextClass(r.return1m, ru)}>{formatSigned(r.return1m)}%</span>
        ) : (
          '—'
        ),
    },
    {
      id: 'reversalScore',
      label: '錯殺反轉分',
      sortKey: 'reversalScore',
      render: (r) => renderReversalBadge(r),
    },
    {
      id: 'nxActionZh',
      label: 'NX梯子',
      render: (r) => (
        <span
          className={
            r.nxCrossState === 'golden_imminent'
              ? 'text-amber-300 font-bold'
              : r.nxCrossState === 'just_crossed_up'
                ? 'text-emerald-300 font-bold'
                : r.nxBlueAboveYellow
                  ? 'text-sky-300 font-medium'
                  : 'text-slate-400'
          }
        >
          {r.nxActionZh || '—'}
        </span>
      ),
    },
    {
      id: 'tdTagZh',
      label: '神奇九轉',
      render: (r) => (
        <span className={(r.tdCount ?? 0) >= 6 ? 'text-fuchsia-300 font-bold' : 'text-slate-400'}>
          {r.tdTagZh || '—'}
        </span>
      ),
    },
  ];

  const toggleCustomCol = (id: string) => {
    setCustomCols((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((c) => c !== id) : prev) : [...prev, id]
    );
  };

  const renderSortTh = (label: string, key: SortKey) => (
    <th
      onClick={() => handleSort(key)}
      className="text-right px-2.5 py-2.5 font-medium cursor-pointer hover:text-white select-none whitespace-nowrap"
    >
      <span className="inline-flex items-center gap-0.5 justify-end">
        {label}
        <ArrowUpDown
          className={`w-3 h-3 ${sortKey === key ? 'text-amber-400' : 'text-slate-600'}`}
        />
      </span>
    </th>
  );

  return (
    <div className="space-y-4">
      {/* Top Header + Save / My Screeners */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Filter className="w-5 h-5 text-amber-400" />
              專業多因子股票篩選器（Investing.com 11 大分類完整對齊）
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              整合公允價值區間、財務健康 5 維度、Piotroski F-Score、自訂 Min/Max 區間、9 大檢視表與同業橫向比較
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              找到 <strong className="font-mono text-amber-300">{sortedRows.length}</strong> 檔標的
            </span>
            <button
              onClick={() => setSaveDialogOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 hover:bg-slate-700 font-medium"
            >
              <Save className="w-3.5 h-3.5 text-amber-400" />
              儲存篩選
            </button>
            <div className="relative">
              <button
                onClick={() => setMyScreenersOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold"
              >
                <Bookmark className="w-3.5 h-3.5" />
                我的篩選 ({savedScreeners.length})
              </button>

              {myScreenersOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-30 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-800 text-xs font-semibold text-slate-200">
                    已儲存的選股策略
                  </div>
                  {savedScreeners.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center">
                      {isSignedIn
                        ? '尚未儲存任何自訂篩選條件，點「儲存篩選」即可建立。'
                        : '登入 Google 帳號後即可跨裝置儲存與套用個人選股條件。'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 max-h-64 overflow-y-auto">
                      {savedScreeners.map((s) => (
                        <div
                          key={s.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-800/70"
                        >
                          <button
                            onClick={() => handleLoadSavedScreener(s)}
                            className="text-left flex-1 min-w-0"
                          >
                            <div className="font-semibold text-slate-100 truncate">{s.name}</div>
                            <div className="text-[11px] text-slate-400">
                              市場：{s.market === 'ALL' ? '台美全部' : s.market === 'TW' ? '台股' : '美股'}
                            </div>
                          </button>
                          <button
                            onClick={() => onDeleteScreener(s.id)}
                            className="p-1 text-slate-500 hover:text-rose-400"
                            title="刪除策略"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Save Screener Inline Form */}
        {saveDialogOpen && (
          <form
            onSubmit={handleSaveCurrentScreener}
            className="p-3.5 rounded-xl bg-slate-950/90 border border-amber-500/40 flex flex-wrap items-center gap-2 text-xs"
          >
            <input
              type="text"
              value={screenerName}
              onChange={(e) => setScreenerName(e.target.value)}
              placeholder="為目前篩選組合命名（例：台美藍籌折價＋F-Score≥7）"
              required
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
            <button
              type="submit"
              disabled={savingScreener}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
            >
              {savingScreener ? '儲存中…' : isSignedIn ? '確認儲存' : '登入後儲存'}
            </button>
            <button
              type="button"
              onClick={() => setSaveDialogOpen(false)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white"
            >
              取消
            </button>
          </form>
        )}

        {/* Market Switch + Quick Search + Reset */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs">
            {[
              { key: 'ALL', label: '台美全部' },
              { key: 'TW', label: '台股 (TW)' },
              { key: 'US', label: '美股 (US)' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => updateFilter('market', m.key as any)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  filters.market === m.key
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => updateFilter('query', e.target.value)}
              placeholder="搜尋代碼、名稱、產業（例：2330、NVDA、半導體、金融…）"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer hover:border-slate-600">
            <input
              type="checkbox"
              checked={filters.fullFundamentalsOnly}
              onChange={(e) => updateFilter('fullFundamentalsOnly', e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 accent-amber-500"
            />
            僅顯示完整財報核心股
          </label>

          {appliedChips.length > 0 && (
            <button
              onClick={resetAll}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white hover:border-slate-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重設全部 ({appliedChips.length})
            </button>
          )}
        </div>

        {/* Master Preset Strategies (Investing.com Popular Screeners) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            大師與熱門精選策略（一鍵套用，亦可再微調條件）：
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-all ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span>{p.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                    {p.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 11-Category Investing.com Filter Tabs */}
        <div className="border-t border-slate-800 pt-3 space-y-3">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'popular', label: '熱門' },
              { id: 'price', label: '價格' },
              { id: 'valuation', label: '估值' },
              { id: 'financials', label: '財務' },
              { id: 'dividends', label: '股息' },
              { id: 'growth', label: '成長' },
              { id: 'returns', label: '報酬' },
              { id: 'risk', label: '風險' },
              { id: 'efficiency', label: '效率獲利' },
              { id: 'technical', label: '技術指標' },
              { id: 'profile', label: '概況' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setFilterTab(t.id as FilterTab)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filterTab === t.id
                    ? 'bg-slate-800 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Filter Tab Panels (each supports Custom Min/Max + Quick Presets) */}
          {filterTab === 'popular' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <RangeInputBox
                label="公允價值上行空間"
                unit="%"
                range={filters.fairValueUpside}
                quickPresets={[
                  { label: '低估 ≥10%', min: '10', max: '' },
                  { label: '顯著低估 ≥20%', min: '20', max: '' },
                  { label: '合理 -5~10%', min: '-5', max: '10' },
                ]}
                onChange={(v) => updateFilter('fairValueUpside', v)}
              />
              <RangeInputBox
                label="財務健康總分"
                unit="1–5"
                range={filters.healthScore}
                quickPresets={[
                  { label: '良好 ≥3.2', min: '3.2', max: '' },
                  { label: '極佳 ≥4.0', min: '4.0', max: '' },
                ]}
                onChange={(v) => updateFilter('healthScore', v)}
              />
              <RangeInputBox
                label="本益比 P/E"
                range={filters.pe}
                quickPresets={[
                  { label: '≤15 低估', min: '0.1', max: '15' },
                  { label: '15–25', min: '15', max: '25' },
                  { label: '25–40', min: '25', max: '40' },
                ]}
                onChange={(v) => updateFilter('pe', v)}
              />
              <RangeInputBox
                label="股息殖利率"
                unit="%"
                range={filters.divYield}
                quickPresets={[
                  { label: '≥2%', min: '2', max: '' },
                  { label: '≥4%', min: '4', max: '' },
                  { label: '≥6%', min: '6', max: '' },
                ]}
                onChange={(v) => updateFilter('divYield', v)}
              />
            </div>
          )}

          {filterTab === 'price' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <RangeInputBox
                label="最新股價"
                range={filters.price}
                quickPresets={[
                  { label: '≤50', min: '', max: '50' },
                  { label: '≤100', min: '', max: '100' },
                  { label: '100–500', min: '100', max: '500' },
                  { label: '≥500', min: '500', max: '' },
                ]}
                onChange={(v) => updateFilter('price', v)}
              />
              <RangeInputBox
                label="今日漲跌幅"
                unit="%"
                range={filters.changePct}
                quickPresets={[
                  { label: '漲 ≥1%', min: '1', max: '' },
                  { label: '強漲 ≥3%', min: '3', max: '' },
                  { label: '跌 ≤-2%', min: '', max: '-2' },
                ]}
                onChange={(v) => updateFilter('changePct', v)}
              />
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-slate-300">最低成交量（萬股）</span>
                <input
                  type="number"
                  value={filters.minVolume}
                  onChange={(e) => updateFilter('minVolume', e.target.value)}
                  placeholder="例：100（代表 ≥ 100萬股）"
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700/90 text-xs font-mono text-white"
                />
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-2 text-xs">
                <div className="text-[11px] font-medium text-slate-300">52 週高低點位階</div>
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.near52wHigh}
                    onChange={(e) => updateFilter('near52wHigh', e.target.checked)}
                    className="accent-amber-500"
                  />
                  距 52 週高點 8% 以內（強勢突破）
                </label>
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.near52wLow}
                    onChange={(e) => updateFilter('near52wLow', e.target.checked)}
                    className="accent-amber-500"
                  />
                  距 52 週低點 12% 以內（底部尋底）
                </label>
              </div>
            </div>
          )}

          {filterTab === 'valuation' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <RangeInputBox
                label="本益比 P/E"
                range={filters.pe}
                quickPresets={[
                  { label: '0–15', min: '0.1', max: '15' },
                  { label: '15–25', min: '15', max: '25' },
                  { label: '>35', min: '35', max: '' },
                ]}
                onChange={(v) => updateFilter('pe', v)}
              />
              <RangeInputBox
                label="股價淨值比 P/B"
                range={filters.pb}
                quickPresets={[
                  { label: '≤1.5', min: '0.1', max: '1.5' },
                  { label: '≤3', min: '0.1', max: '3' },
                  { label: '>5', min: '5', max: '' },
                ]}
                onChange={(v) => updateFilter('pb', v)}
              />
              <RangeInputBox
                label="PEG 成長本益比"
                range={filters.peg}
                quickPresets={[
                  { label: '≤1.0 便宜', min: '0.1', max: '1.0' },
                  { label: '≤1.5 合理', min: '0.1', max: '1.5' },
                ]}
                onChange={(v) => updateFilter('peg', v)}
              />
              <RangeInputBox
                label="股價營收比 P/S"
                range={filters.ps}
                quickPresets={[
                  { label: '≤2', min: '0.1', max: '2' },
                  { label: '≤5', min: '0.1', max: '5' },
                ]}
                onChange={(v) => updateFilter('ps', v)}
              />
              <RangeInputBox
                label="企業倍數 EV/EBITDA"
                range={filters.evEbitda}
                quickPresets={[
                  { label: '≤12', min: '0.1', max: '12' },
                  { label: '≤20', min: '0.1', max: '20' },
                ]}
                onChange={(v) => updateFilter('evEbitda', v)}
              />
              <RangeInputBox
                label="公允價值上行空間"
                unit="%"
                range={filters.fairValueUpside}
                quickPresets={[
                  { label: '≥10% 低估', min: '10', max: '' },
                  { label: '≥20% 顯著低估', min: '20', max: '' },
                ]}
                onChange={(v) => updateFilter('fairValueUpside', v)}
              />
            </div>
          )}

          {filterTab === 'financials' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <RangeInputBox
                label="毛利率 Gross Margin"
                unit="%"
                range={filters.grossMargin}
                quickPresets={[
                  { label: '≥30%', min: '30', max: '' },
                  { label: '≥50% 護城河', min: '50', max: '' },
                ]}
                onChange={(v) => updateFilter('grossMargin', v)}
              />
              <RangeInputBox
                label="營業利益率 Operating Margin"
                unit="%"
                range={filters.operatingMargin}
                quickPresets={[
                  { label: '≥15%', min: '15', max: '' },
                  { label: '≥30%', min: '30', max: '' },
                ]}
                onChange={(v) => updateFilter('operatingMargin', v)}
              />
              <RangeInputBox
                label="淨利率 Net Margin"
                unit="%"
                range={filters.netMargin}
                quickPresets={[
                  { label: '≥10%', min: '10', max: '' },
                  { label: '≥20%', min: '20', max: '' },
                ]}
                onChange={(v) => updateFilter('netMargin', v)}
              />
            </div>
          )}

          {filterTab === 'dividends' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <RangeInputBox
                label="股息殖利率"
                unit="%"
                range={filters.divYield}
                quickPresets={[
                  { label: '≥2%', min: '2', max: '' },
                  { label: '≥4%', min: '4', max: '' },
                  { label: '≥6%', min: '6', max: '' },
                ]}
                onChange={(v) => updateFilter('divYield', v)}
              />
              <RangeInputBox
                label="盈餘配息率 Payout Ratio"
                unit="%"
                range={filters.payoutRatio}
                quickPresets={[
                  { label: '20–65% 穩健', min: '20', max: '65' },
                  { label: '≤80% 安全', min: '1', max: '80' },
                ]}
                onChange={(v) => updateFilter('payoutRatio', v)}
              />
              <RangeInputBox
                label="連續配息年數"
                unit="年"
                range={filters.divStreakYears}
                quickPresets={[
                  { label: '≥10年', min: '10', max: '' },
                  { label: '≥20年 股息貴族', min: '20', max: '' },
                ]}
                onChange={(v) => updateFilter('divStreakYears', v)}
              />
            </div>
          )}

          {filterTab === 'growth' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <RangeInputBox
                label="營收年增率 Revenue YoY"
                unit="%"
                range={filters.revGrowth}
                quickPresets={[
                  { label: '≥10%', min: '10', max: '' },
                  { label: '≥20% 高成長', min: '20', max: '' },
                ]}
                onChange={(v) => updateFilter('revGrowth', v)}
              />
              <RangeInputBox
                label="EPS 盈餘成長率 YoY"
                unit="%"
                range={filters.epsGrowth}
                quickPresets={[
                  { label: '≥15%', min: '15', max: '' },
                  { label: '≥30% 爆發成長', min: '30', max: '' },
                ]}
                onChange={(v) => updateFilter('epsGrowth', v)}
              />
            </div>
          )}

          {filterTab === 'returns' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <RangeInputBox
                label="近 1 週報酬"
                unit="%"
                range={filters.return1w}
                quickPresets={[{ label: '>2%', min: '2', max: '' }, { label: '<-3%', min: '', max: '-3' }]}
                onChange={(v) => updateFilter('return1w', v)}
              />
              <RangeInputBox
                label="近 1 月報酬"
                unit="%"
                range={filters.return1m}
                quickPresets={[{ label: '>5%', min: '5', max: '' }, { label: '<0%', min: '', max: '0' }]}
                onChange={(v) => updateFilter('return1m', v)}
              />
              <RangeInputBox
                label="近 3 月報酬"
                unit="%"
                range={filters.return3m}
                quickPresets={[{ label: '>10%', min: '10', max: '' }, { label: '<0%', min: '', max: '0' }]}
                onChange={(v) => updateFilter('return3m', v)}
              />
              <RangeInputBox
                label="年初至今 YTD"
                unit="%"
                range={filters.returnYtd}
                quickPresets={[{ label: '>15%', min: '15', max: '' }, { label: '<0%', min: '', max: '0' }]}
                onChange={(v) => updateFilter('returnYtd', v)}
              />
              <RangeInputBox
                label="近 1 年報酬"
                unit="%"
                range={filters.return1y}
                quickPresets={[{ label: '>20%', min: '20', max: '' }, { label: '<0%', min: '', max: '0' }]}
                onChange={(v) => updateFilter('return1y', v)}
              />
            </div>
          )}

          {filterTab === 'risk' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <RangeInputBox
                label="Beta 波動係數"
                range={filters.beta}
                quickPresets={[
                  { label: '≤0.85 低波動', min: '', max: '0.85' },
                  { label: '0.85–1.25 溫和', min: '0.85', max: '1.25' },
                  { label: '≥1.4 高彈性', min: '1.4', max: '' },
                ]}
                onChange={(v) => updateFilter('beta', v)}
              />
              <RangeInputBox
                label="負債股權比 Debt/Equity"
                unit="%"
                range={filters.debtToEquity}
                quickPresets={[
                  { label: '≤40% 超低負債', min: '', max: '40' },
                  { label: '≤100% 穩健', min: '', max: '100' },
                ]}
                onChange={(v) => updateFilter('debtToEquity', v)}
              />
              <RangeInputBox
                label="流動比率 Current Ratio"
                range={filters.currentRatio}
                quickPresets={[
                  { label: '≥1.5 安全', min: '1.5', max: '' },
                  { label: '≥2.0 充裕', min: '2.0', max: '' },
                ]}
                onChange={(v) => updateFilter('currentRatio', v)}
              />
            </div>
          )}

          {filterTab === 'efficiency' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <RangeInputBox
                label="股東權益報酬率 ROE"
                unit="%"
                range={filters.roe}
                quickPresets={[
                  { label: '≥15% 優質', min: '15', max: '' },
                  { label: '≥25% 巴菲特級', min: '25', max: '' },
                ]}
                onChange={(v) => updateFilter('roe', v)}
              />
              <RangeInputBox
                label="資產報酬率 ROA"
                unit="%"
                range={filters.roa}
                quickPresets={[
                  { label: '≥8%', min: '8', max: '' },
                  { label: '≥15%', min: '15', max: '' },
                ]}
                onChange={(v) => updateFilter('roa', v)}
              />
              <RangeInputBox
                label="Piotroski F-Score"
                unit="0–9"
                range={filters.piotroski}
                quickPresets={[
                  { label: '≥7 財務強健', min: '7', max: '' },
                  { label: '≥8 頂尖', min: '8', max: '' },
                ]}
                onChange={(v) => updateFilter('piotroski', v)}
              />
              <RangeInputBox
                label="財務健康總分"
                unit="1–5"
                range={filters.healthScore}
                quickPresets={[
                  { label: '≥3.5', min: '3.5', max: '' },
                  { label: '≥4.0 極佳', min: '4.0', max: '' },
                ]}
                onChange={(v) => updateFilter('healthScore', v)}
              />
            </div>
          )}

          {filterTab === 'technical' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-slate-300">技術總評</span>
                <select
                  value={filters.techRating}
                  onChange={(e) => updateFilter('techRating', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限評級</option>
                  <option value="strong_buy">強力買進</option>
                  <option value="buy_or_strong">買進或強力買進</option>
                  <option value="sell_or_strong">賣出或強力賣出</option>
                </select>
              </div>
              <RangeInputBox
                label="RSI (14)"
                range={filters.rsi14}
                quickPresets={[
                  { label: '<35 超賣', min: '', max: '35' },
                  { label: '55–75 多頭', min: '55', max: '75' },
                  { label: '>70 超買', min: '70', max: '' },
                ]}
                onChange={(v) => updateFilter('rsi14', v)}
              />
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-sky-300">NX 黃藍梯子（獨家）</span>
                <select
                  value={filters.nxFilter}
                  onChange={(e) => updateFilter('nxFilter', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限狀態</option>
                  <option value="golden_imminent">藍帶向上準備穿過黃帶（金叉醞釀）</option>
                  <option value="imminent_or_crossed">藍帶準備上穿 ＋ 剛上穿黃帶（起漲全收錄）</option>
                  <option value="just_crossed_up">藍帶剛上穿黃帶（近 5 日金叉）</option>
                  <option value="blue_above">藍梯在黃梯上方（多頭排列）</option>
                  <option value="pullback">回踩藍／黃梯支撐觀察</option>
                  <option value="blue_below">藍梯在黃梯下方（空頭壓制）</option>
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-fuchsia-300">神奇九轉 TD9（moomoo 規則）</span>
                <select
                  value={filters.tdFilter}
                  onChange={(e) => updateFilter('tdFilter', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限計數</option>
                  <option value="high_turn">第 6–9 轉（接近轉折）</option>
                  <option value="up_high">高 7–9（上漲過熱留意）</option>
                  <option value="down_low">低 7–9（下跌止跌觀察）</option>
                  <option value="exact_9">正好出現高 9 / 低 9</option>
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-violet-300">布林通道 %B (20,2)</span>
                <select
                  value={filters.bollFilter}
                  onChange={(e) => updateFilter('bollFilter', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限位置</option>
                  <option value="near_lower">貼近或跌破下軌 (%B ≤ 20%)</option>
                  <option value="near_upper">貼近或突破上軌 (%B ≥ 80%)</option>
                  <option value="above_mid">站上中軌 (多頭區)</option>
                  <option value="below_mid">位於中軌下方 (空頭區)</option>
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-teal-300">超級趨勢 Supertrend</span>
                <select
                  value={filters.supertrendFilter}
                  onChange={(e) => updateFilter('supertrendFilter', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限方向</option>
                  <option value="bull">多頭綠帶保護中</option>
                  <option value="bear">空頭紅帶壓制中</option>
                </select>
              </div>
              <RangeInputBox
                label="錯殺反轉評分 (QCOM 公式)"
                unit="0–100"
                range={filters.reversalScore}
                quickPresets={[
                  { label: '≥50 築底觀察', min: '50', max: '' },
                  { label: '≥65 左側卡位', min: '65', max: '' },
                  { label: '≥80 主升起漲', min: '80', max: '' },
                ]}
                onChange={(v) => updateFilter('reversalScore', v)}
              />
              <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1.5">
                <span className="text-[11px] font-medium text-amber-300">錯殺反轉階段（四維公式）</span>
                <select
                  value={filters.reversalStage}
                  onChange={(e) => updateFilter('reversalStage', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限階段</option>
                  <option value="breakout">主升起漲（≥80 分 · 放量點火）</option>
                  <option value="accumulate_plus">左側卡位以上（≥65 分）</option>
                  <option value="accumulate">僅左側卡位（65–79 分 · 試單區）</option>
                  <option value="watch_plus">築底觀察以上（≥50 分）</option>
                </select>
              </div>
            </div>
          )}

          {filterTab === 'profile' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-slate-300">產業板塊</span>
                <select
                  value={filters.sector}
                  onChange={(e) => updateFilter('sector', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="ALL">全部板塊</option>
                  {sectors.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-slate-300">交易所 / 市場類型</span>
                <select
                  value={filters.exchange}
                  onChange={(e) => updateFilter('exchange', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="ALL">全部交易所</option>
                  {exchanges.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 space-y-1.5">
                <span className="text-[11px] font-medium text-slate-300">市值規模（折合美元）</span>
                <select
                  value={filters.capRange}
                  onChange={(e) => updateFilter('capRange', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="any">不限市值</option>
                  <option value="mega">超大型股 (≥ $100B)</option>
                  <option value="large">大型股 (≥ $10B)</option>
                  <option value="mid">中型股 ($1B–$10B)</option>
                  <option value="small">中小型股 (&lt; $1B)</option>
                </select>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 flex items-center">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.aiSemiOnly}
                    onChange={(e) => updateFilter('aiSemiOnly', e.target.checked)}
                    className="accent-amber-500"
                  />
                  僅顯示 AI 與半導體核心供應鏈
                </label>
              </div>
            </div>
          )}

          {/* Applied Filters Chips Bar (Individual Removal) */}
          {appliedChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-400">已套用條件：</span>
              {appliedChips.map((chip) => (
                <span
                  key={chip.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-[11px] text-amber-200"
                >
                  {chip.label}
                  <button
                    onClick={chip.clear}
                    className="hover:text-white ml-0.5"
                    title="移除此條件"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Results Toolbar: 9 Investing.com View Tabs + Peer Compare + Batch Watchlist + CSV */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs">
            {[
              { id: 'overview', label: '總覽' },
              { id: 'insights', label: '洞見 (公允/健康)' },
              { id: 'valuation', label: '估值' },
              { id: 'returns', label: '報酬' },
              { id: 'technical', label: '技術' },
              { id: 'financials', label: '財務' },
              { id: 'growth', label: '成長' },
              { id: 'risk', label: '風險' },
              { id: 'custom', label: '自訂欄位' },
            ].map((vt) => (
              <button
                key={vt.id}
                onClick={() => setViewTab(vt.id as ViewTab)}
                className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  viewTab === vt.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                }`}
              >
                {vt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {selectedSymbols.size > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 border border-sky-500/40 rounded-lg px-2.5 py-1">
                <span className="text-sky-300 font-semibold">已選 {selectedSymbols.size} 檔</span>
                <button
                  onClick={() => setPeerModalOpen(true)}
                  disabled={selectedSymbols.size < 2}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 disabled:opacity-40"
                  title="勾選 2～4 檔即可開啟同業橫向並排比較"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  同業比較 ({Math.min(4, selectedSymbols.size)})
                </button>
                <select
                  value={batchGroup}
                  onChange={(e) => setBatchGroup(e.target.value)}
                  className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                >
                  {availableGroups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleBatchAdd}
                  disabled={batchAdding}
                  className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
                >
                  {batchAdding ? '加入中…' : '批次加自選'}
                </button>
                <button
                  onClick={() => setSelectedSymbols(new Set())}
                  className="text-slate-400 hover:text-white px-1"
                  title="清空勾選"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600"
            >
              <Download className="w-3.5 h-3.5" />
              匯出 CSV
            </button>
          </div>
        </div>

        {/* Custom View Column Picker */}
        {viewTab === 'custom' && (
          <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-950/70 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-400 mr-1">
              <Columns className="w-3.5 h-3.5 text-amber-400" />
              勾選自訂欄位（自動記憶）：
            </span>
            {CUSTOM_COL_CATALOG.map((col) => {
              const on = customCols.includes(col.id);
              return (
                <button
                  key={col.id}
                  onClick={() => toggleCustomCol(col.id)}
                  className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                    on
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200 font-semibold'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {on ? '✓ ' : ''}
                  {col.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Table Content */}
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            載入台美股即時行情、財報指標與公允價值評分中…
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-300">{error}</div>
        ) : visibleRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm text-slate-300">沒有符合目前條件組合的股票</div>
            <button
              onClick={resetAll}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-amber-300 hover:bg-slate-700"
            >
              放寬條件並重設全部
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
                  <th className="w-8 px-2.5 py-2.5 text-center" title="勾選 2~4 檔可做同業比較或批次加自選">
                    選
                  </th>
                  <th className="w-8 px-1.5 py-2.5 text-center">星</th>
                  <th className="text-left px-3 py-2.5 font-medium whitespace-nowrap">標的</th>
                  {renderSortTh('最新價', 'price')}
                  {renderSortTh('日漲跌', 'changePercent')}

                  {viewTab === 'overview' && (
                    <>
                      {renderSortTh('市值', 'marketCapB')}
                      {renderSortTh('P/E', 'pe')}
                      {renderSortTh('殖利率', 'divYield')}
                      {renderSortTh('健康分', 'healthScore')}
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">技術總評</th>
                      {renderSortTh('成交量', 'volume')}
                    </>
                  )}

                  {viewTab === 'insights' && (
                    <>
                      <th className="text-right px-2.5 py-2.5 font-medium whitespace-nowrap">公允價值區間</th>
                      {renderSortTh('公允空間%', 'fairValueUpsidePct')}
                      {renderSortTh('財務健康', 'healthScore')}
                      {renderSortTh('F-Score', 'piotroskiScore')}
                      {renderSortTh('錯殺反轉', 'reversalScore')}
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">NX 梯子</th>
                    </>
                  )}

                  {viewTab === 'valuation' && (
                    <>
                      {renderSortTh('市值', 'marketCapB')}
                      {renderSortTh('P/E', 'pe')}
                      {renderSortTh('P/B', 'pb')}
                      {renderSortTh('PEG', 'peg')}
                      {renderSortTh('P/S', 'ps')}
                      {renderSortTh('EV/EBITDA', 'evEbitda')}
                      {renderSortTh('殖利率%', 'divYield')}
                    </>
                  )}

                  {viewTab === 'returns' && (
                    <>
                      {renderSortTh('1週', 'return1w')}
                      {renderSortTh('1月', 'return1m')}
                      {renderSortTh('3月', 'return3m')}
                      {renderSortTh('YTD', 'returnYtd')}
                      {renderSortTh('1年', 'return1y')}
                      <th className="text-right px-2.5 py-2.5 font-medium whitespace-nowrap">距52週高</th>
                    </>
                  )}

                  {viewTab === 'technical' && (
                    <>
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">技術總評</th>
                      {renderSortTh('錯殺反轉', 'reversalScore')}
                      {renderSortTh('RSI(14)', 'rsi14')}
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">NX 黃藍梯子</th>
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">超級趨勢</th>
                      <th className="text-center px-2.5 py-2.5 font-medium whitespace-nowrap">神奇九轉</th>
                      <th className="text-right px-2.5 py-2.5 font-medium whitespace-nowrap">布林 %B</th>
                    </>
                  )}

                  {viewTab === 'financials' && (
                    <>
                      {renderSortTh('毛利率%', 'grossMargin')}
                      {renderSortTh('營益率%', 'operatingMargin')}
                      {renderSortTh('淨利率%', 'netMargin')}
                      {renderSortTh('ROE%', 'roe')}
                      {renderSortTh('ROA%', 'roa')}
                      {renderSortTh('F-Score', 'piotroskiScore')}
                    </>
                  )}

                  {viewTab === 'growth' && (
                    <>
                      {renderSortTh('營收成長%', 'revGrowth')}
                      {renderSortTh('EPS成長%', 'epsGrowth')}
                      {renderSortTh('PEG', 'peg')}
                      {renderSortTh('ROE%', 'roe')}
                      {renderSortTh('公允空間%', 'fairValueUpsidePct')}
                    </>
                  )}

                  {viewTab === 'risk' && (
                    <>
                      {renderSortTh('Beta', 'beta')}
                      {renderSortTh('負債比D/E%', 'debtToEquity')}
                      {renderSortTh('流動比率', 'currentRatio')}
                      {renderSortTh('配息率%', 'payoutRatio')}
                      {renderSortTh('連配年數', 'divStreakYears')}
                      {renderSortTh('健康分', 'healthScore')}
                    </>
                  )}

                  {viewTab === 'custom' &&
                    CUSTOM_COL_CATALOG.filter((c) => customCols.includes(c.id)).map((col) =>
                      col.sortKey ? (
                        <React.Fragment key={col.id}>{renderSortTh(col.label, col.sortKey)}</React.Fragment>
                      ) : (
                        <th key={col.id} className="text-right px-2.5 py-2.5 font-medium whitespace-nowrap">
                          {col.label}
                        </th>
                      )
                    )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visibleRows.map((r) => {
                  const watched = watchedSet.has(r.symbol);
                  const selected = selectedSymbols.has(r.symbol);
                  return (
                    <tr
                      key={r.symbol}
                      className={`hover:bg-slate-800/45 transition-colors ${
                        selected ? 'bg-sky-500/10' : ''
                      }`}
                    >
                      <td className="px-2.5 py-2.5 text-center">
                        <button
                          onClick={() => toggleSelectRow(r.symbol)}
                          className={`w-4 h-4 rounded border inline-flex items-center justify-center ${
                            selected
                              ? 'bg-sky-500 border-sky-400 text-slate-950'
                              : 'border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                      </td>
                      <td className="px-1.5 py-2.5 text-center">
                        <button
                          onClick={() =>
                            onToggleWatchlist({
                              symbol: r.symbol,
                              market: r.market,
                              nameZh: r.nameZh,
                              group: r.market === 'TW' ? '台股追蹤' : '美股追蹤',
                            })
                          }
                          className={`p-0.5 ${watched ? 'text-amber-400' : 'text-slate-600 hover:text-amber-300'}`}
                          title={watched ? '已於自選股' : '加入自選股'}
                        >
                          <Star className={`w-3.5 h-3.5 ${watched ? 'fill-amber-400' : ''}`} />
                        </button>
                      </td>
                      <td
                        onClick={() => onSelectInstrument(r.symbol)}
                        className="px-3 py-2.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              r.market === 'TW'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-sky-500/15 text-sky-300'
                            }`}
                          >
                            {r.market}
                          </span>
                          <span className="font-mono font-bold text-white">{r.code}</span>
                          <span className="text-slate-200 truncate max-w-[130px]">{r.nameZh}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {r.sectorZh} · {r.industryZh}
                        </div>
                      </td>
                      <td
                        onClick={() => onSelectInstrument(r.symbol)}
                        className="px-2.5 py-2.5 text-right font-mono tabular-nums font-semibold text-white cursor-pointer"
                      >
                        {formatRawNumber(r.price)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[11px] font-semibold ${getMoveBadgeClass(
                            r.changePercent,
                            redUp
                          )}`}
                        >
                          {formatSigned(r.changePercent)}%
                        </span>
                      </td>

                      {viewTab === 'overview' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {formatCap(r.marketCapB, r.currency)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.pe !== null ? r.pe.toFixed(1) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {r.divYield !== null ? `${r.divYield.toFixed(2)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                            {r.healthScore ? (
                              <span
                                className={
                                  r.healthScore >= 4
                                    ? 'text-emerald-300 font-bold'
                                    : r.healthScore >= 3.2
                                      ? 'text-sky-300 font-semibold'
                                      : 'text-amber-300'
                                }
                              >
                                {r.healthScore.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                                r.technicalCode,
                                redUp
                              )}`}
                            >
                              {r.technicalLabelZh}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-400">
                            {formatVolume(r.volume)}
                          </td>
                        </>
                      )}

                      {viewTab === 'insights' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                            {r.fairValue ? (
                              <div>
                                <div className="flex items-center justify-end gap-1">
                                  <span className="text-amber-200 font-bold">
                                    {formatRawNumber(r.fairValue)}
                                  </span>
                                  {r.fairValueIsSingleModel && (
                                    <span
                                      title="該股缺乏完整財報成長率，僅以 1 套本益比模型推算，參考度較低"
                                      className="font-sans px-1 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[9px] font-semibold"
                                    >
                                      僅1模型
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {formatRawNumber(r.fairValueLow)}–{formatRawNumber(r.fairValueHigh)}
                                  {r.fairValueProfileZh && (
                                    <span className="font-sans ml-1 text-slate-500">
                                      · {r.fairValueProfileZh.replace('模型', '')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {r.fairValueUpsidePct !== null && r.fairValueUpsidePct !== undefined ? (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${
                                  r.fairValueUpsidePct >= 5
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                    : r.fairValueUpsidePct <= -5
                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                      : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                }`}
                              >
                                {formatSigned(r.fairValueUpsidePct)}%
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {r.healthScore ? (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${
                                  r.healthScore >= 4
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                    : r.healthScore >= 3.2
                                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                      : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                }`}
                              >
                                {r.healthScore.toFixed(1)} {r.healthLabelZh}
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                            {r.piotroskiScore !== null && r.piotroskiScore !== undefined ? (
                              <span
                                className={
                                  r.piotroskiScore >= 7
                                    ? 'text-emerald-300 font-bold'
                                    : 'text-slate-300'
                                }
                              >
                                {r.piotroskiScore}/9
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                            {renderReversalBadge(r)}
                          </td>
                          <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                            {r.nxCrossState === 'golden_imminent' || r.nxCrossState === 'just_crossed_up' ? (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                  r.nxCrossState === 'golden_imminent'
                                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                                    : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                                }`}
                              >
                                {r.nxActionZh}
                                {r.nxGapPct !== null && r.nxGapPct !== undefined && (
                                  <span className="font-mono opacity-85">
                                    ({r.nxGapPct > 0 ? '+' : ''}{r.nxGapPct.toFixed(1)}%)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span
                                className={`text-[11px] font-medium ${
                                  r.nxBlueAboveYellow === true
                                    ? 'text-sky-300'
                                    : r.nxBlueAboveYellow === false
                                      ? 'text-amber-300/80'
                                      : 'text-slate-600'
                                }`}
                              >
                                {r.nxActionZh || '—'}
                              </span>
                            )}
                          </td>
                        </>
                      )}

                      {viewTab === 'valuation' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {formatCap(r.marketCapB, r.currency)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.pe !== null ? r.pe.toFixed(1) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.pb !== null ? r.pb.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.peg !== null ? r.peg.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.ps !== null && r.ps !== undefined ? r.ps.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.evEbitda !== null && r.evEbitda !== undefined ? r.evEbitda.toFixed(1) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {r.divYield !== null ? `${r.divYield.toFixed(2)}%` : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'returns' && (
                        <>
                          {[r.return1w, r.return1m, r.return3m, r.returnYtd, r.return1y].map((val, idx) => (
                            <td key={idx} className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                              {val !== null && val !== undefined ? (
                                <span className={getMoveTextClass(val, redUp)}>
                                  {formatSigned(val)}%
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                          ))}
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {r.distFrom52wHighPct !== null ? `${r.distFrom52wHighPct.toFixed(1)}%` : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'technical' && (
                        <>
                          <td className="px-2.5 py-2.5 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                                r.technicalCode,
                                redUp
                              )}`}
                            >
                              {r.technicalLabelZh}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                            {renderReversalBadge(r)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.rsi14 !== null ? r.rsi14.toFixed(1) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                            {r.nxCrossState === 'golden_imminent' || r.nxCrossState === 'just_crossed_up' ? (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                  r.nxCrossState === 'golden_imminent'
                                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                                    : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                                }`}
                              >
                                {r.nxActionZh}
                                {r.nxGapPct !== null && r.nxGapPct !== undefined && (
                                  <span className="font-mono opacity-85">
                                    ({r.nxGapPct > 0 ? '+' : ''}{r.nxGapPct.toFixed(1)}%)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span
                                className={
                                  r.nxBlueAboveYellow === true
                                    ? 'text-sky-300 font-semibold'
                                    : r.nxBlueAboveYellow === false
                                      ? 'text-amber-300/80'
                                      : 'text-slate-600'
                                }
                              >
                                {r.nxActionZh || '—'}
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                            {r.supertrendBull === true ? (
                              <span className="text-emerald-300 font-semibold">綠帶多頭</span>
                            ) : r.supertrendBull === false ? (
                              <span className="text-rose-300">紅帶空頭</span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono whitespace-nowrap">
                            <span
                              className={
                                (r.tdCount ?? 0) >= 6
                                  ? 'px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200 font-bold'
                                  : 'text-slate-400'
                              }
                            >
                              {r.tdTagZh || '—'}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-violet-300">
                            {r.bollPercentB !== null && r.bollPercentB !== undefined
                              ? `${r.bollPercentB.toFixed(0)}%`
                              : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'financials' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.grossMargin !== null && r.grossMargin !== undefined ? `${r.grossMargin.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.operatingMargin !== null && r.operatingMargin !== undefined ? `${r.operatingMargin.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.netMargin !== null && r.netMargin !== undefined ? `${r.netMargin.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-300 font-semibold">
                            {r.roe !== null && r.roe !== undefined ? `${r.roe.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.roa !== null && r.roa !== undefined ? `${r.roa.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-sky-300 font-bold">
                            {r.piotroskiScore !== null && r.piotroskiScore !== undefined ? `${r.piotroskiScore}/9` : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'growth' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                            {r.revGrowth !== null && r.revGrowth !== undefined ? (
                              <span className={r.revGrowth >= 0 ? 'text-emerald-300 font-semibold' : 'text-rose-300'}>
                                {formatSigned(r.revGrowth)}%
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                            {r.epsGrowth !== null && r.epsGrowth !== undefined ? (
                              <span className={r.epsGrowth >= 0 ? 'text-emerald-300 font-semibold' : 'text-rose-300'}>
                                {formatSigned(r.epsGrowth)}%
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.peg !== null ? r.peg.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.roe !== null && r.roe !== undefined ? `${r.roe.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {r.fairValueUpsidePct !== null && r.fairValueUpsidePct !== undefined
                              ? `${formatSigned(r.fairValueUpsidePct)}%`
                              : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'risk' && (
                        <>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.beta !== null ? r.beta.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.debtToEquity !== null && r.debtToEquity !== undefined ? `${r.debtToEquity.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.currentRatio !== null && r.currentRatio !== undefined ? r.currentRatio.toFixed(2) : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.payoutRatio !== null && r.payoutRatio !== undefined ? `${r.payoutRatio.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {r.divStreakYears !== null && r.divStreakYears !== undefined ? `${r.divStreakYears}年` : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-300 font-bold">
                            {r.healthScore ? `${r.healthScore.toFixed(1)}/5` : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'custom' &&
                        CUSTOM_COL_CATALOG.filter((c) => customCols.includes(c.id)).map((col) => (
                          <td key={col.id} className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                            {col.render(r, redUp)}
                          </td>
                        ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination / Show More */}
        {sortedRows.length > pageSize && (
          <div className="px-4 py-3 border-t border-slate-800 text-center">
            <button
              onClick={() => setPageSize((s) => s + 50)}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              顯示更多（目前 {visibleRows.length} / 共 {sortedRows.length} 檔）
            </button>
          </div>
        )}
      </div>

      {/* Peer Comparison Modal (InvestingPro 同業橫向比較) */}
      {peerModalOpen && selectedRowsForCompare.length >= 2 && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPeerModalOpen(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 px-5 py-4 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <GitCompareArrows className="w-5 h-5 text-sky-400" />
                  同業橫向並排比較（Peer Comparison）
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  綠字標示該項目表現最佳之標的，點擊個股名稱可直接進入 K 線與專業洞見
                </p>
              </div>
              <button
                onClick={() => setPeerModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-left px-3 py-2.5 text-slate-400 font-medium w-40">比較指標</th>
                    {selectedRowsForCompare.map((r) => (
                      <th key={r.symbol} className="text-right px-3 py-2.5">
                        <button
                          onClick={() => {
                            setPeerModalOpen(false);
                            onSelectInstrument(r.symbol);
                          }}
                          className="text-right hover:underline"
                        >
                          <div className="font-mono font-bold text-white text-sm">{r.code}</div>
                          <div className="text-[11px] font-normal text-slate-400">{r.nameZh}</div>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {[
                    { label: '最新股價', get: (r: ScreenerRow) => r.price, fmt: (v: number) => formatRawNumber(v), better: 'none' },
                    { label: '日漲跌幅', get: (r: ScreenerRow) => r.changePercent, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                    { label: '公允價值均值', get: (r: ScreenerRow) => r.fairValue ?? null, fmt: (v: number) => formatRawNumber(v), better: 'none' },
                    { label: '公允上行空間', get: (r: ScreenerRow) => r.fairValueUpsidePct ?? null, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                    { label: '財務健康總分 (/5)', get: (r: ScreenerRow) => r.healthScore ?? null, fmt: (v: number) => v.toFixed(1), better: 'max' },
                    { label: 'Piotroski F-Score (/9)', get: (r: ScreenerRow) => r.piotroskiScore ?? null, fmt: (v: number) => `${v}/9`, better: 'max' },
                    { label: '本益比 P/E', get: (r: ScreenerRow) => r.pe, fmt: (v: number) => v.toFixed(1), better: 'min' },
                    { label: '股價淨值比 P/B', get: (r: ScreenerRow) => r.pb, fmt: (v: number) => v.toFixed(2), better: 'min' },
                    { label: 'PEG 成長倍數', get: (r: ScreenerRow) => r.peg, fmt: (v: number) => v.toFixed(2), better: 'min' },
                    { label: '毛利率 (%)', get: (r: ScreenerRow) => r.grossMargin ?? null, fmt: (v: number) => `${v.toFixed(1)}%`, better: 'max' },
                    { label: '營業利益率 (%)', get: (r: ScreenerRow) => r.operatingMargin ?? null, fmt: (v: number) => `${v.toFixed(1)}%`, better: 'max' },
                    { label: 'ROE (%)', get: (r: ScreenerRow) => r.roe ?? null, fmt: (v: number) => `${v.toFixed(1)}%`, better: 'max' },
                    { label: '營收年增率 (%)', get: (r: ScreenerRow) => r.revGrowth ?? null, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                    { label: 'EPS 成長率 (%)', get: (r: ScreenerRow) => r.epsGrowth ?? null, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                    { label: '股息殖利率 (%)', get: (r: ScreenerRow) => r.divYield, fmt: (v: number) => `${v.toFixed(2)}%`, better: 'max' },
                    { label: '負債股權比 D/E (%)', get: (r: ScreenerRow) => r.debtToEquity ?? null, fmt: (v: number) => `${v.toFixed(1)}%`, better: 'min' },
                    { label: '流動比率', get: (r: ScreenerRow) => r.currentRatio ?? null, fmt: (v: number) => v.toFixed(2), better: 'max' },
                    { label: 'Beta 波動係數', get: (r: ScreenerRow) => r.beta, fmt: (v: number) => v.toFixed(2), better: 'min' },
                    { label: '近 1 月報酬 (%)', get: (r: ScreenerRow) => r.return1m, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                    { label: '近 1 年報酬 (%)', get: (r: ScreenerRow) => r.return1y ?? null, fmt: (v: number) => `${formatSigned(v)}%`, better: 'max' },
                  ].map((metric) => {
                    const validVals = selectedRowsForCompare
                      .map((r) => metric.get(r))
                      .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
                    const bestVal =
                      validVals.length >= 2 && metric.better !== 'none'
                        ? metric.better === 'max'
                          ? Math.max(...validVals)
                          : Math.min(...validVals)
                        : null;
                    return (
                      <tr key={metric.label} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-sans text-slate-300">{metric.label}</td>
                        {selectedRowsForCompare.map((r) => {
                          const v = metric.get(r);
                          const isBest = bestVal !== null && v === bestVal;
                          return (
                            <td
                              key={r.symbol}
                              className={`px-3 py-2 text-right ${
                                isBest ? 'text-emerald-300 font-bold bg-emerald-500/10' : 'text-slate-200'
                              }`}
                            >
                              {v !== null && v !== undefined ? metric.fmt(v) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <tr className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-sans text-slate-300">NX 黃藍梯子 / 技術總評</td>
                    {selectedRowsForCompare.map((r) => (
                      <td key={r.symbol} className="px-3 py-2 text-right font-sans">
                        <span className="text-sky-300 mr-1.5">{r.nxActionZh || '—'}</span>
                        <span className="text-slate-400">/ {r.technicalLabelZh}</span>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
