import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Check,
  Download,
  Filter,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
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

interface ScreenerFilters {
  market: 'ALL' | 'TW' | 'US';
  query: string;
  sector: string;
  priceRange: string;
  peRange: string;
  pbRange: string;
  yieldRange: string;
  pegRange: string;
  capRange: string;
  changeRange: string;
  return1mRange: string;
  rsiRange: string;
  techRating: string;
  tdFilter: string;
  bollFilter: string;
  near52wHigh: boolean;
  aiSemiOnly: boolean;
}

const DEFAULT_FILTERS: ScreenerFilters = {
  market: 'ALL',
  query: '',
  sector: 'ALL',
  priceRange: 'any',
  peRange: 'any',
  pbRange: 'any',
  yieldRange: 'any',
  pegRange: 'any',
  capRange: 'any',
  changeRange: 'any',
  return1mRange: 'any',
  rsiRange: 'any',
  techRating: 'any',
  tdFilter: 'any',
  bollFilter: 'any',
  near52wHigh: false,
  aiSemiOnly: false,
};

interface PresetDef {
  id: string;
  label: string;
  badge: string;
  apply: Partial<ScreenerFilters>;
}

const PRESETS: PresetDef[] = [
  {
    id: 'momentum',
    label: '上漲動能強',
    badge: '動能',
    apply: { changeRange: 'gt1', techRating: 'buy_or_strong' },
  },
  {
    id: 'td_turn',
    label: '神奇九轉 6–9 轉折',
    badge: 'TD9',
    apply: { tdFilter: 'high_turn' },
  },
  {
    id: 'boll_low',
    label: '布林下軌超賣觀察',
    badge: 'BOLL',
    apply: { bollFilter: 'near_lower' },
  },
  {
    id: 'high_yield',
    label: '高股息精選',
    badge: '殖利率 ≥ 4%',
    apply: { yieldRange: 'gte4' },
  },
  {
    id: 'value',
    label: '低本益比價值股',
    badge: 'P/E ≤ 15',
    apply: { peRange: '0_15', pbRange: 'lte2' },
  },
  {
    id: 'strong_buy',
    label: '技術面強力買進',
    badge: '多頭',
    apply: { techRating: 'strong_buy' },
  },
  {
    id: 'near_high',
    label: '近 52 週高點',
    badge: '突破',
    apply: { near52wHigh: true },
  },
  {
    id: 'ai_semi',
    label: 'AI 與半導體核心',
    badge: '熱門主題',
    apply: { aiSemiOnly: true },
  },
  {
    id: 'under_100',
    label: '百元以下親民股',
    badge: '≤ 100',
    apply: { priceRange: 'lte100' },
  },
];

type FilterTab = 'hot' | 'price' | 'valuation' | 'dividend' | 'returns' | 'technical';
type ViewTab = 'overview' | 'valuation' | 'returns' | 'technical';
type SortKey =
  | 'marketCapB'
  | 'price'
  | 'changePercent'
  | 'pe'
  | 'pb'
  | 'divYield'
  | 'peg'
  | 'volume'
  | 'return1m'
  | 'return3m'
  | 'rsi14';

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
    if (capB >= 1000) return `NT$${(capB / 1000).toFixed(2)} 兆`;
    return `NT$${capB.toFixed(0)} 億`;
  }
  if (capB >= 1000) return `$${(capB / 1000).toFixed(2)}T`;
  return `$${capB.toFixed(0)}B`;
}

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_FILTERS);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('hot');
  const [viewTab, setViewTab] = useState<ViewTab>('overview');
  const [sortKey, setSortKey] = useState<SortKey>('marketCapB');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState(50);

  // Batch watchlist selection
  const [selectedSymbols, setSelectedSymbols] = useState<Set<string>>(new Set());
  const [batchGroup, setBatchGroup] = useState('核心持股');
  const [batchAdding, setBatchAdding] = useState(false);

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
    setPageSize(50);
  };

  const resetAll = () => {
    setActivePreset(null);
    setFilters(DEFAULT_FILTERS);
    setPageSize(50);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.sector !== 'ALL') count++;
    if (filters.priceRange !== 'any') count++;
    if (filters.peRange !== 'any') count++;
    if (filters.pbRange !== 'any') count++;
    if (filters.yieldRange !== 'any') count++;
    if (filters.pegRange !== 'any') count++;
    if (filters.capRange !== 'any') count++;
    if (filters.changeRange !== 'any') count++;
    if (filters.return1mRange !== 'any') count++;
    if (filters.rsiRange !== 'any') count++;
    if (filters.techRating !== 'any') count++;
    if (filters.tdFilter !== 'any') count++;
    if (filters.bollFilter !== 'any') count++;
    if (filters.near52wHigh) count++;
    if (filters.aiSemiOnly) count++;
    return count;
  }, [filters]);

  const filteredRows = useMemo(() => {
    const q = filters.query.trim().toLowerCase();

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

      // Price filter
      if (filters.priceRange === 'lte50' && r.price > 50) return false;
      if (filters.priceRange === 'lte100' && r.price > 100) return false;
      if (filters.priceRange === '100_500' && (r.price < 100 || r.price > 500)) return false;
      if (filters.priceRange === 'gte500' && r.price < 500) return false;

      // PE filter
      if (filters.peRange !== 'any') {
        if (r.pe === null || r.pe <= 0) return false;
        if (filters.peRange === '0_15' && r.pe > 15) return false;
        if (filters.peRange === '15_25' && (r.pe < 15 || r.pe > 25)) return false;
        if (filters.peRange === '25_40' && (r.pe < 25 || r.pe > 40)) return false;
        if (filters.peRange === 'gt40' && r.pe <= 40) return false;
      }

      // PB filter
      if (filters.pbRange !== 'any') {
        if (r.pb === null || r.pb <= 0) return false;
        if (filters.pbRange === 'lte1.5' && r.pb > 1.5) return false;
        if (filters.pbRange === 'lte2' && r.pb > 2) return false;
        if (filters.pbRange === 'gt5' && r.pb <= 5) return false;
      }

      // Dividend Yield filter
      if (filters.yieldRange !== 'any') {
        if (r.divYield === null) return false;
        if (filters.yieldRange === 'gte2' && r.divYield < 2) return false;
        if (filters.yieldRange === 'gte4' && r.divYield < 4) return false;
        if (filters.yieldRange === 'gte6' && r.divYield < 6) return false;
      }

      // PEG filter
      if (filters.pegRange !== 'any') {
        if (r.peg === null || r.peg <= 0) return false;
        if (filters.pegRange === 'lte1' && r.peg > 1) return false;
        if (filters.pegRange === 'lte1.5' && r.peg > 1.5) return false;
      }

      // Market Cap filter (normalized to USD Billion rough threshold: TW / 32)
      if (filters.capRange !== 'any') {
        if (r.marketCapB === null) return false;
        const capUsdB = r.currency === 'TWD' ? r.marketCapB / 32 : r.marketCapB;
        if (filters.capRange === 'mega' && capUsdB < 100) return false;
        if (filters.capRange === 'large' && capUsdB < 10) return false;
        if (filters.capRange === 'mid' && (capUsdB < 1 || capUsdB >= 10)) return false;
        if (filters.capRange === 'small' && capUsdB >= 1) return false;
      }

      // Daily Change filter
      if (filters.changeRange === 'gt3' && r.changePercent < 3) return false;
      if (filters.changeRange === 'gt1' && r.changePercent < 1) return false;
      if (filters.changeRange === 'lt_neg1' && r.changePercent > -1) return false;
      if (filters.changeRange === 'lt_neg3' && r.changePercent > -3) return false;

      // 1M Return filter
      if (filters.return1mRange !== 'any') {
        if (r.return1m === null) return false;
        if (filters.return1mRange === 'gt5' && r.return1m < 5) return false;
        if (filters.return1mRange === 'gt10' && r.return1m < 10) return false;
        if (filters.return1mRange === 'lt0' && r.return1m >= 0) return false;
      }

      // RSI filter
      if (filters.rsiRange !== 'any') {
        if (r.rsi14 === null) return false;
        if (filters.rsiRange === 'oversold' && r.rsi14 >= 35) return false;
        if (filters.rsiRange === 'bullish' && (r.rsi14 < 55 || r.rsi14 > 75)) return false;
        if (filters.rsiRange === 'overbought' && r.rsi14 <= 70) return false;
      }

      // Technical Rating filter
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

      // Near 52W High
      if (filters.near52wHigh) {
        if (r.distFrom52wHighPct === null || r.distFrom52wHighPct < -8) return false;
      }

      // TD Sequential filter
      if (filters.tdFilter !== 'any') {
        const tdCount = r.tdCount ?? 0;
        const tdType = r.tdType ?? 'none';
        if (filters.tdFilter === 'high_turn' && tdCount < 6) return false;
        if (filters.tdFilter === 'up_high' && (tdType !== 'up' || tdCount < 7)) return false;
        if (filters.tdFilter === 'down_low' && (tdType !== 'down' || tdCount < 7)) return false;
        if (filters.tdFilter === 'exact_9' && tdCount !== 9) return false;
      }

      // Bollinger Bands %B filter
      if (filters.bollFilter !== 'any') {
        if (r.bollPercentB === null || r.bollPercentB === undefined) return false;
        if (filters.bollFilter === 'near_lower' && r.bollPercentB > 20) return false;
        if (filters.bollFilter === 'near_upper' && r.bollPercentB < 80) return false;
        if (filters.bollFilter === 'above_mid' && r.bollPercentB < 50) return false;
        if (filters.bollFilter === 'below_mid' && r.bollPercentB >= 50) return false;
      }

      return true;
    });
  }, [rows, filters]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      const diff = Number(av) - Number(bv);
      return sortDir === 'asc' ? diff : -diff;
    });
    return copy;
  }, [filteredRows, sortKey, sortDir]);

  const visibleRows = sortedRows.slice(0, pageSize);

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
    const header = '代碼,名稱,市場,板塊,產業,最新價,幣別,日變動(%),本益比,股價淨值比,殖利率(%),技術總評,成交量\n';
    const body = sortedRows
      .map(
        (r) =>
          `${r.code},"${r.nameZh}",${r.market},"${r.sectorZh}","${r.industryZh}",${r.price},${r.currency},${r.changePercent},${r.pe ?? ''},${r.pb ?? ''},${r.divYield ?? ''},${r.technicalLabelZh},${r.volume}`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stock_screener_${filters.market.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Top Header + Save / My Screeners */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Filter className="w-5 h-5 text-amber-400" />
              台美股多因子股票篩選器
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              整合台股證交所基本面與美股核心權值，自由組合估值、殖利率、動能與技術指標篩選條件
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              找到 <strong className="font-mono text-amber-300">{sortedRows.length}</strong> 檔股票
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
            className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-950 border border-amber-500/35 text-xs"
          >
            <input
              type="text"
              required
              maxLength={80}
              placeholder="輸入此篩選策略名稱（例：台股低本益比高殖利率）"
              value={screenerName}
              onChange={(e) => setScreenerName(e.target.value)}
              className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100"
            />
            <button
              type="submit"
              disabled={savingScreener}
              className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
            >
              {savingScreener ? '儲存中…' : '確認儲存'}
            </button>
            <button
              type="button"
              onClick={() => setSaveDialogOpen(false)}
              className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              取消
            </button>
          </form>
        )}

        {/* Strategy Preset Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            快捷策略：
          </span>
          {PRESETS.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => applyPreset(p)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-all ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-slate-950 border-slate-700/80 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                <span>{p.label}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-amber-300">
                  {p.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Category Tabs + Search + Reset */}
        <div className="pt-2 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'hot', label: '熱門' },
                { id: 'price', label: '價格與量能' },
                { id: 'valuation', label: '估值' },
                { id: 'dividend', label: '股息' },
                { id: 'returns', label: '回報' },
                { id: 'technical', label: '技術面' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilterTab(t.id as FilterTab)}
                  className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                    filterTab === t.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              {activeFilterCount > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-semibold">
                  已套用 {activeFilterCount} 項條件
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1">
                <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
                <input
                  type="text"
                  value={filters.query}
                  onChange={(e) => updateFilter('query', e.target.value)}
                  placeholder="篩選代碼、名稱或產業…"
                  className="bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none w-40 sm:w-48"
                />
              </div>
              {(activeFilterCount > 0 || filters.query || filters.market !== 'ALL') && (
                <button
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重設
                </button>
              )}
            </div>
          </div>

          {/* Filter Dropdown Controls by Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {filterTab === 'hot' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">市值規模</label>
                  <select
                    value={filters.capRange}
                    onChange={(e) => updateFilter('capRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何市值</option>
                    <option value="mega">超大型股（≥ 1000 億美元等值）</option>
                    <option value="large">大型權值股（≥ 100 億美元等值）</option>
                    <option value="mid">中型股（10–100 億美元等值）</option>
                    <option value="small">中小型股（&lt; 10 億美元等值）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">本益比 (P/E)</label>
                  <select
                    value={filters.peRange}
                    onChange={(e) => updateFilter('peRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="0_15">低估值（≤ 15 倍）</option>
                    <option value="15_25">合理區間（15–25 倍）</option>
                    <option value="25_40">成長區間（25–40 倍）</option>
                    <option value="gt40">高成長（&gt; 40 倍）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">股息殖利率 (%)</label>
                  <select
                    value={filters.yieldRange}
                    onChange={(e) => updateFilter('yieldRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="gte2">≥ 2%</option>
                    <option value="gte4">高股息（≥ 4%）</option>
                    <option value="gte6">超高股息（≥ 6%）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">板塊產業</label>
                  <select
                    value={filters.sector}
                    onChange={(e) => updateFilter('sector', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="ALL">全部板塊</option>
                    {sectors.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {filterTab === 'price' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">最新成交價區間</label>
                  <select
                    value={filters.priceRange}
                    onChange={(e) => updateFilter('priceRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何價格</option>
                    <option value="lte50">50 元以下</option>
                    <option value="lte100">100 元以下</option>
                    <option value="100_500">100 – 500 元</option>
                    <option value="gte500">500 元以上高價股</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">單日漲跌幅 (%)</label>
                  <select
                    value={filters.changeRange}
                    onChange={(e) => updateFilter('changeRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何漲跌</option>
                    <option value="gt3">強勢上漲（≥ +3%）</option>
                    <option value="gt1">穩步上漲（≥ +1%）</option>
                    <option value="lt_neg1">拉回修正（≤ -1%）</option>
                    <option value="lt_neg3">顯著回檔（≤ -3%）</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filters.near52wHigh}
                      onChange={(e) => updateFilter('near52wHigh', e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span className="text-slate-200">僅顯示接近 52 週高點（8% 內）</span>
                  </label>
                </div>
              </>
            )}

            {filterTab === 'valuation' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">本益比 (P/E)</label>
                  <select
                    value={filters.peRange}
                    onChange={(e) => updateFilter('peRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="0_15">≤ 15 倍</option>
                    <option value="15_25">15 – 25 倍</option>
                    <option value="25_40">25 – 40 倍</option>
                    <option value="gt40">&gt; 40 倍</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">股價淨值比 (P/B)</label>
                  <select
                    value={filters.pbRange}
                    onChange={(e) => updateFilter('pbRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="lte1.5">低於 1.5 倍（深價值）</option>
                    <option value="lte2">低於 2.0 倍</option>
                    <option value="gt5">高於 5.0 倍</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">市盈增長比 (PEG)</label>
                  <select
                    value={filters.pegRange}
                    onChange={(e) => updateFilter('pegRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="lte1">被低估成長股（≤ 1.0）</option>
                    <option value="lte1.5">合理成長（≤ 1.5）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">市值規模</label>
                  <select
                    value={filters.capRange}
                    onChange={(e) => updateFilter('capRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="mega">超大型股</option>
                    <option value="large">大型權值股</option>
                    <option value="mid">中型股</option>
                    <option value="small">中小型股</option>
                  </select>
                </div>
              </>
            )}

            {filterTab === 'dividend' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">股息殖利率 (%)</label>
                  <select
                    value={filters.yieldRange}
                    onChange={(e) => updateFilter('yieldRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="gte2">穩健配息（≥ 2%）</option>
                    <option value="gte4">高股息（≥ 4%）</option>
                    <option value="gte6">超高股息（≥ 6%）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">搭配本益比安全邊際</label>
                  <select
                    value={filters.peRange}
                    onChange={(e) => updateFilter('peRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">不限制</option>
                    <option value="0_15">≤ 15 倍（避免賺股息賠價差）</option>
                    <option value="15_25">15 – 25 倍</option>
                  </select>
                </div>
              </>
            )}

            {filterTab === 'returns' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">日變動 (%)</label>
                  <select
                    value={filters.changeRange}
                    onChange={(e) => updateFilter('changeRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="gt3">≥ +3%</option>
                    <option value="gt1">≥ +1%</option>
                    <option value="lt_neg1">≤ -1%</option>
                    <option value="lt_neg3">≤ -3%</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">近 1 月報酬率 (%)</label>
                  <select
                    value={filters.return1mRange}
                    onChange={(e) => updateFilter('return1mRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="gt5">上漲 ≥ +5%</option>
                    <option value="gt10">飆漲 ≥ +10%</option>
                    <option value="lt0">近月回檔（&lt; 0%）</option>
                  </select>
                </div>
              </>
            )}

            {filterTab === 'technical' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">神奇九轉 (TD Sequential)</label>
                  <select
                    value={filters.tdFilter}
                    onChange={(e) => updateFilter('tdFilter', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何序列</option>
                    <option value="high_turn">高/低 6–9 轉折觀察區</option>
                    <option value="down_low">低 7–9（止跌反彈機會）</option>
                    <option value="up_high">高 7–9（短線過熱警示）</option>
                    <option value="exact_9">剛觸發完整 9 轉</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">布林帶位階 (%B)</label>
                  <select
                    value={filters.bollFilter}
                    onChange={(e) => updateFilter('bollFilter', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何位置</option>
                    <option value="near_lower">貼近／跌破下軌（%B ≤ 20%）</option>
                    <option value="near_upper">貼近／突破上軌（%B ≥ 80%）</option>
                    <option value="above_mid">站上中軌（%B ≥ 50%）</option>
                    <option value="below_mid">位於中軌下方（%B &lt; 50%）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">日線技術總評</label>
                  <select
                    value={filters.techRating}
                    onChange={(e) => updateFilter('techRating', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何評級</option>
                    <option value="strong_buy">強力買進</option>
                    <option value="buy_or_strong">買進／強力買進</option>
                    <option value="sell_or_strong">賣出／強力賣出</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">RSI (14) 強弱區間</label>
                  <select
                    value={filters.rsiRange}
                    onChange={(e) => updateFilter('rsiRange', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                  >
                    <option value="any">任何</option>
                    <option value="oversold">超賣反彈區（&lt; 35）</option>
                    <option value="bullish">多頭強勢區（55 – 75）</option>
                    <option value="overbought">高檔超買區（&gt; 70）</option>
                  </select>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Batch Add Watchlist Toolbar */}
      {selectedSymbols.size > 0 && (
        <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-semibold text-amber-200">
            已勾選 <span className="font-mono text-white">{selectedSymbols.size}</span> 檔股票
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-slate-300">加入分類：</label>
            <select
              value={batchGroup}
              onChange={(e) => setBatchGroup(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {batchAdding ? '加入中…' : '批次加入自選股'}
            </button>
            <button
              onClick={() => setSelectedSymbols(new Set())}
              className="text-slate-400 hover:text-white px-2"
            >
              取消勾選
            </button>
          </div>
        </div>
      )}

      {/* Results Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        {/* Market switcher + Column view tabs + CSV export */}
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Market Switcher */}
            <div className="inline-flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-xs">
              {[
                { id: 'ALL', label: '台美全部' },
                { id: 'TW', label: '台灣 (TW)' },
                { id: 'US', label: '美國 (US)' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateFilter('market', m.id as 'ALL' | 'TW' | 'US')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors ${
                    filters.market === m.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Column View Tabs */}
            <div className="flex items-center gap-1 text-xs">
              {[
                { id: 'overview', label: '概覽' },
                { id: 'valuation', label: '估值' },
                { id: 'returns', label: '回報' },
                { id: 'technical', label: '技術面' },
              ].map((v) => (
                <button
                  key={v.id}
                  onClick={() => setViewTab(v.id as ViewTab)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    viewTab === v.id
                      ? 'bg-slate-800 text-amber-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={exportCsv}
            disabled={sortedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            匯出 CSV
          </button>
        </div>

        {error && (
          <div className="p-6 text-center text-sm text-rose-300">{error}</div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="w-9 px-3 py-2.5 text-center">選取</th>
                <th className="w-9 px-2 py-2.5 text-center">自選</th>
                <th className="text-left px-3 py-2.5 font-medium">代碼／名稱</th>
                <th className="text-left px-3 py-2.5 font-medium hidden md:table-cell">板塊／產業</th>

                {viewTab === 'overview' && (
                  <>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('marketCapB')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        市值 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('pe')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        本益比 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('divYield')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        殖利率 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('price')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        最新成交價 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('changePercent')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        日變動(%) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-center px-4 py-2.5 font-medium">技術總評</th>
                  </>
                )}

                {viewTab === 'valuation' && (
                  <>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('marketCapB')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        市值 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('pe')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        本益比 (P/E) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('pb')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        股價淨值比 (P/B) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('peg')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        市盈增長比 (PEG) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-4 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('divYield')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        股息殖利率 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </>
                )}

                {viewTab === 'returns' && (
                  <>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('price')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        最新價 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('changePercent')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        日變動(%) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('return1m')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        近 1 月(%) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('return3m')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        近 3 月(%) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-4 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('volume')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        成交量 <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </>
                )}

                {viewTab === 'technical' && (
                  <>
                    <th className="text-right px-3 py-2.5 font-medium">最新價</th>
                    <th className="text-center px-3 py-2.5 font-medium">神奇九轉</th>
                    <th className="text-right px-3 py-2.5 font-medium">布林帶 %B</th>
                    <th className="text-right px-3 py-2.5 font-medium">
                      <button
                        onClick={() => handleSort('rsi14')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        RSI (14) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right px-3 py-2.5 font-medium">距 52 週高點</th>
                    <th className="text-center px-4 py-2.5 font-medium">日線技術總評</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-400">
                    正在載入台股證交所與美股全市場篩選資料…
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center text-slate-400">
                    沒有符合目前篩選條件的股票，請放寬條件或點「重設」。
                  </td>
                </tr>
              ) : (
                visibleRows.map((r) => {
                  const watched = watchedSet.has(r.symbol);
                  const checked = selectedSymbols.has(r.symbol);
                  return (
                    <tr
                      key={r.symbol}
                      onClick={() => onSelectInstrument(r.symbol)}
                      className={`hover:bg-slate-800/50 cursor-pointer transition-colors ${
                        checked ? 'bg-amber-500/10' : ''
                      }`}
                    >
                      <td
                        className="px-3 py-2.5 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectRow(r.symbol);
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="accent-amber-500 cursor-pointer"
                        />
                      </td>
                      <td
                        className="px-2 py-2.5 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWatchlist({
                            symbol: r.symbol,
                            market: r.market,
                            nameZh: r.nameZh,
                          });
                        }}
                      >
                        <button className="p-1 rounded hover:bg-slate-700" aria-label="加入自選股">
                          <Star
                            className={`w-4 h-4 ${
                              watched
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-600 hover:text-amber-300'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded font-semibold ${
                              r.market === 'TW'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-sky-500/15 text-sky-300'
                            }`}
                          >
                            {r.market === 'TW' ? '台' : '美'}
                          </span>
                          <span className="font-mono text-amber-200">{r.code}</span>
                          <span className="truncate max-w-[140px]">{r.nameZh}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{r.exchangeZh}</div>
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell">
                        <div className="text-slate-200">{r.sectorZh}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                          {r.industryZh}
                        </div>
                      </td>

                      {viewTab === 'overview' && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                            {formatCap(r.marketCapB, r.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.pe !== null ? `${r.pe.toFixed(1)}x` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {r.divYield !== null && r.divYield > 0 ? `${r.divYield.toFixed(2)}%` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                            {r.currency === 'USD' ? '$' : 'NT$'}
                            {formatRawNumber(r.price)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border font-semibold ${getMoveBadgeClass(
                                r.change,
                                redUp
                              )}`}
                            >
                              {formatSigned(r.changePercent)}%
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                                r.technicalCode,
                                redUp
                              )}`}
                            >
                              {r.technicalLabelZh}
                            </span>
                          </td>
                        </>
                      )}

                      {viewTab === 'valuation' && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {formatCap(r.marketCapB, r.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white font-semibold">
                            {r.pe !== null ? `${r.pe.toFixed(2)}x` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.pb !== null ? `${r.pb.toFixed(2)}x` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.peg !== null ? r.peg.toFixed(2) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-300 font-semibold">
                            {r.divYield !== null && r.divYield > 0 ? `${r.divYield.toFixed(2)}%` : '—'}
                          </td>
                        </>
                      )}

                      {viewTab === 'returns' && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white font-semibold">
                            {formatRawNumber(r.price)}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${getMoveTextClass(
                              r.changePercent,
                              redUp
                            )}`}
                          >
                            {formatSigned(r.changePercent)}%
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                              r.return1m !== null
                                ? getMoveTextClass(r.return1m, redUp)
                                : 'text-slate-500'
                            }`}
                          >
                            {r.return1m !== null ? `${formatSigned(r.return1m)}%` : '—'}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                              r.return3m !== null
                                ? getMoveTextClass(r.return3m, redUp)
                                : 'text-slate-500'
                            }`}
                          >
                            {r.return3m !== null ? `${formatSigned(r.return3m)}%` : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                            {formatVolume(r.volume)}
                          </td>
                        </>
                      )}

                      {viewTab === 'technical' && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white font-semibold">
                            {formatRawNumber(r.price)}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {r.tdTagZh && r.tdTagZh !== '—' && r.tdTagZh !== '無序列' ? (
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${
                                  r.tdType === 'up'
                                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                }`}
                              >
                                {r.tdTagZh}
                              </span>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-violet-300">
                            {r.bollPercentB !== null && r.bollPercentB !== undefined
                              ? `${r.bollPercentB.toFixed(1)}%`
                              : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {r.rsi14 !== null ? r.rsi14.toFixed(1) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {r.distFrom52wHighPct !== null ? `${r.distFrom52wHighPct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                                r.technicalCode,
                                redUp
                              )}`}
                            >
                              {r.technicalLabelZh}
                            </span>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {sortedRows.length > pageSize && (
          <div className="px-4 py-3 border-t border-slate-800 text-center">
            <button
              onClick={() => setPageSize((s) => s + 50)}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              顯示更多股票（目前顯示 {visibleRows.length} / {sortedRows.length} 檔）
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
