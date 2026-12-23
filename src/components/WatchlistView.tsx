import React, { useEffect, useMemo, useState } from 'react';
import { FolderPlus, Plus, Search, Star, Tag, Trash2 } from 'lucide-react';
import type { InstrumentOverview, WatchlistItem } from '../types';
import {
  formatRawNumber,
  formatSigned,
  getDisplayCode,
  getMoveBadgeClass,
  getMoveTextClass,
  getRatingBadgeClass,
} from '../lib/format';
import { Sparkline } from './Sparkline';

export const DEFAULT_WATCHLIST_GROUPS = [
  '核心持股',
  'AI 半導體',
  '高股息存股',
  '波段觀察',
  '長期追蹤',
];

interface SearchCandidate {
  symbol: string;
  market: string;
  nameZh: string;
  exchangeZh: string;
}

interface WatchlistViewProps {
  watchlists: WatchlistItem[];
  quoteMap: Map<string, InstrumentOverview>;
  redUp: boolean;
  isSignedIn: boolean;
  onSelectInstrument: (symbol: string) => void;
  onAddWatchlist: (item: {
    symbol: string;
    market: string;
    nameZh: string;
    group: string;
    note?: string;
  }) => Promise<void>;
  onUpdateWatchlistItem: (
    id: string,
    updates: { group?: string; note?: string }
  ) => Promise<void>;
  onRemoveWatchlist: (item: WatchlistItem) => Promise<void>;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlists,
  quoteMap,
  redUp,
  isSignedIn,
  onSelectInstrument,
  onAddWatchlist,
  onUpdateWatchlistItem,
  onRemoveWatchlist,
}) => {
  const [marketTab, setMarketTab] = useState<'ALL' | 'TW' | 'US' | 'OTHER'>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');

  // Quick Add Bar（支援公司名稱與代碼聯想搜尋）
  const [quickCode, setQuickCode] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<SearchCandidate | null>(null);
  const [suggestions, setSuggestions] = useState<SearchCandidate[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [searchingSuggest, setSearchingSuggest] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickGroup, setQuickGroup] = useState('核心持股');
  const [customGroupInput, setCustomGroupInput] = useState('');
  const [adding, setAdding] = useState(false);

  // Editing custom group inline
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupValue, setEditingGroupValue] = useState('');

  useEffect(() => {
    const q = quickCode.trim();
    if (!q) {
      setSuggestions([]);
      setSearchingSuggest(false);
      return;
    }
    let cancelled = false;
    setSearchingSuggest(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`);
        if (!cancelled && res.ok) {
          const data = await res.json();
          setSuggestions(data.results || []);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearchingSuggest(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [quickCode]);

  const allGroups = useMemo(() => {
    const set = new Set<string>(DEFAULT_WATCHLIST_GROUPS);
    for (const w of watchlists) {
      if (w.group && w.group.trim()) set.add(w.group.trim());
    }
    return [...set];
  }, [watchlists]);

  const counts = useMemo(() => {
    let tw = 0;
    let us = 0;
    let other = 0;
    for (const w of watchlists) {
      if (w.market === 'TW') tw++;
      else if (w.market === 'US') us++;
      else other++;
    }
    return { all: watchlists.length, tw, us, other };
  }, [watchlists]);

  const filtered = useMemo(() => {
    return watchlists.filter((w) => {
      if (marketTab === 'TW' && w.market !== 'TW') return false;
      if (marketTab === 'US' && w.market !== 'US') return false;
      if (marketTab === 'OTHER' && (w.market === 'TW' || w.market === 'US')) return false;
      if (groupFilter === 'UNGROUPED') {
        if (w.group && w.group.trim()) return false;
      } else if (groupFilter !== 'ALL') {
        if ((w.group || '').trim() !== groupFilter) return false;
      }
      return true;
    });
  }, [watchlists, marketTab, groupFilter]);

  const submitCandidate = async (candidate: SearchCandidate) => {
    const finalGroup = (customGroupInput.trim() || quickGroup).slice(0, 40);
    setQuickError(null);
    setAdding(true);
    try {
      await onAddWatchlist({
        symbol: candidate.symbol,
        market: candidate.market,
        nameZh: candidate.nameZh || getDisplayCode(candidate.symbol),
        group: finalGroup,
      });
      setQuickCode('');
      setSelectedCandidate(null);
      setSuggestions([]);
      setSuggestOpen(false);
      setCustomGroupInput('');
    } finally {
      setAdding(false);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    const trimmed = quickCode.trim();
    if (!trimmed) return;

    // 1. 若使用者已點選聯想清單標的，直接採用
    if (selectedCandidate) {
      await submitCandidate(selectedCandidate);
      return;
    }

    // 2. 優先以目前建議清單或即時查詢後端搜尋 API 解析中文公司名／代碼
    setAdding(true);
    try {
      let picked: SearchCandidate | null = suggestions[0] || null;
      if (!picked) {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.results) && data.results.length > 0) {
            picked = data.results[0];
          }
        }
      }

      if (picked && /^[A-Z]+:[A-Z0-9._^-]+$/.test(picked.symbol)) {
        await submitCandidate(picked);
        return;
      }

      // 3. 若輸入的是標準純英文／數字代碼，直接構造 canonical symbol
      const raw = trimmed.toUpperCase();
      let symbol = '';
      let market = 'US';
      if (/^(TW|US|FX):[A-Z0-9._^-]+$/.test(raw)) {
        symbol = raw;
        market = raw.split(':')[0];
      } else if (/^\d{4,6}[A-Z]?$/.test(raw)) {
        symbol = `TW:${raw}`;
        market = 'TW';
      } else if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(raw)) {
        symbol = `US:${raw}`;
        market = 'US';
      } else {
        setQuickError(`找不到符合「${trimmed}」的台美股公司，請確認公司名稱或直接輸入股票代碼（如 2330、NVDA）。`);
        return;
      }

      const existingMeta = quoteMap.get(symbol);
      await submitCandidate({
        symbol,
        market,
        nameZh: existingMeta?.nameZh || (market === 'TW' ? `台股 ${symbol.slice(3)}` : symbol.slice(3)),
        exchangeZh: market === 'TW' ? '台股' : '美股',
      });
    } finally {
      setAdding(false);
    }
  };

  const handleSaveInlineGroup = async (id: string) => {
    const val = editingGroupValue.trim().slice(0, 40);
    setEditingGroupId(null);
    await onUpdateWatchlistItem(id, { group: val });
  };

  return (
    <div className="space-y-4">
      {/* Quick Add + Create Group Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <FolderPlus className="w-4 h-4 text-amber-400" />
            快速加入自選股並指定分類
          </h3>
          {!isSignedIn && (
            <span className="text-xs text-amber-300/90">
              未登入也可直接加入（自動暫存本機；登入 Google 後自動雲端同步）
            </span>
          )}
        </div>
        <form onSubmit={handleQuickAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              maxLength={40}
              placeholder="輸入公司名稱或代碼（如 南亞科、2330、輝達）"
              value={quickCode}
              onFocus={() => setSuggestOpen(true)}
              onBlur={() => setTimeout(() => setSuggestOpen(false), 220)}
              onChange={(e) => {
                setQuickCode(e.target.value);
                setSelectedCandidate(null);
                setQuickError(null);
                setSuggestOpen(true);
              }}
              className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-lg pl-8 pr-3 py-2 text-slate-100 focus:outline-none"
            />
            {suggestOpen && quickCode.trim() && (
              <div className="absolute left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-40 max-h-64 overflow-y-auto">
                {searchingSuggest && suggestions.length === 0 ? (
                  <div className="px-3 py-2.5 text-slate-400 text-xs">搜尋公司中…</div>
                ) : suggestions.length === 0 ? (
                  <div className="px-3 py-2.5 text-slate-400 text-xs">
                    找不到「{quickCode.trim()}」，請試著輸入簡稱或代碼
                  </div>
                ) : (
                  suggestions.slice(0, 8).map((cand) => (
                    <button
                      key={cand.symbol}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => submitCandidate(cand)}
                      className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center justify-between gap-2 border-b border-slate-800/60 last:border-0"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-white">{cand.nameZh}</span>
                        <span className="ml-1.5 font-mono text-amber-300">
                          {getDisplayCode(cand.symbol)}
                        </span>
                      </div>
                      <span className="text-[10px] text-amber-400 font-semibold shrink-0">
                        + 加入
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <select
            value={quickGroup}
            onChange={(e) => setQuickGroup(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
          >
            {allGroups.map((g) => (
              <option key={g} value={g}>
                分類：{g}
              </option>
            ))}
          </select>
          <input
            type="text"
            maxLength={40}
            placeholder="或直接輸入新分類名稱（選填）"
            value={customGroupInput}
            onChange={(e) => setCustomGroupInput(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
          />
          <button
            type="submit"
            disabled={adding}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {adding ? '加入中…' : '加入自選股'}
          </button>
        </form>
        {quickError && (
          <div className="mt-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
            {quickError}
          </div>
        )}
      </div>

      {/* Categorized Watchlist Container */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        {/* Layer 1: Market Tabs */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-white flex items-center gap-2 mr-2">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              我的分類自選股
            </h2>
            {[
              { id: 'ALL', label: `全部 (${counts.all})` },
              { id: 'TW', label: `台股 (${counts.tw})` },
              { id: 'US', label: `美股 (${counts.us})` },
              ...(counts.other > 0 ? [{ id: 'OTHER', label: `指數／匯率 (${counts.other})` }] : []),
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => setMarketTab(m.id as 'ALL' | 'TW' | 'US' | 'OTHER')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  marketTab === m.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Layer 2: Custom Group Filter Pills */}
        <div className="px-5 py-2.5 border-b border-slate-800/80 bg-slate-950/40 flex items-center gap-1.5 overflow-x-auto text-xs">
          <span className="text-slate-400 flex items-center gap-1 mr-1 whitespace-nowrap">
            <Tag className="w-3.5 h-3.5 text-sky-400" />
            自訂分類：
          </span>
          <button
            onClick={() => setGroupFilter('ALL')}
            className={`px-2.5 py-1 rounded-full border whitespace-nowrap ${
              groupFilter === 'ALL'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            全部分類
          </button>
          {allGroups.map((g) => {
            const countInGroup = watchlists.filter((w) => (w.group || '').trim() === g).length;
            return (
              <button
                key={g}
                onClick={() => setGroupFilter(g)}
                className={`px-2.5 py-1 rounded-full border whitespace-nowrap ${
                  groupFilter === g
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {g} {countInGroup > 0 ? `(${countInGroup})` : ''}
              </button>
            );
          })}
          <button
            onClick={() => setGroupFilter('UNGROUPED')}
            className={`px-2.5 py-1 rounded-full border whitespace-nowrap ${
              groupFilter === 'UNGROUPED'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            未分類
          </button>
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            {isSignedIn
              ? '此分類下目前沒有自選股，可由上方快速加入，或前往「股票篩選器」批次勾選加入。'
              : '登入 Google 帳號後即可依台股、美股與自訂主題分類管理您的個人自選股清單。'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">市場／標的</th>
                  <th className="text-left px-3 py-2.5 font-medium">所屬分類</th>
                  <th className="text-right px-3 py-2.5 font-medium">最新價</th>
                  <th className="text-right px-3 py-2.5 font-medium">漲跌／幅度</th>
                  <th className="text-center px-3 py-2.5 font-medium hidden sm:table-cell">近月走勢</th>
                  <th className="text-center px-3 py-2.5 font-medium">技術總評</th>
                  <th className="text-right px-4 py-2.5 font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((w) => {
                  const live = quoteMap.get(w.symbol);
                  const isEditing = editingGroupId === w.id;
                  return (
                    <tr
                      key={w.id}
                      onClick={() => onSelectInstrument(w.symbol)}
                      className="hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded font-semibold ${
                              w.market === 'TW'
                                ? 'bg-amber-500/15 text-amber-300'
                                : w.market === 'US'
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'bg-purple-500/15 text-purple-300'
                            }`}
                          >
                            {w.market === 'TW' ? '台股' : w.market === 'US' ? '美股' : '其他'}
                          </span>
                          <span>{live?.nameZh || w.nameZh}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {getDisplayCode(w.symbol)}
                        </div>
                      </td>

                      <td
                        className="px-3 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              maxLength={40}
                              autoFocus
                              value={editingGroupValue}
                              onChange={(e) => setEditingGroupValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlineGroup(w.id);
                                if (e.key === 'Escape') setEditingGroupId(null);
                              }}
                              className="w-28 bg-slate-950 border border-amber-400 rounded px-2 py-1 text-xs text-white"
                            />
                            <button
                              onClick={() => handleSaveInlineGroup(w.id)}
                              className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[11px]"
                            >
                              存
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={w.group || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__custom__') {
                                  setEditingGroupId(w.id);
                                  setEditingGroupValue(w.group || '');
                                } else {
                                  onUpdateWatchlistItem(w.id, { group: val });
                                }
                              }}
                              className="bg-slate-950 border border-slate-700 hover:border-slate-500 rounded-lg px-2 py-1 text-[11px] text-sky-300"
                            >
                              <option value="">未分類</option>
                              {allGroups.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                              <option value="__custom__">+ 自訂分類名稱…</option>
                            </select>
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right font-mono tabular-nums text-white font-semibold">
                        {live ? formatRawNumber(live.quote.price) : '載入中…'}
                      </td>

                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {live ? (
                          <>
                            <span
                              className={`inline-block px-2 py-0.5 rounded border font-semibold ${getMoveBadgeClass(
                                live.quote.change,
                                redUp
                              )}`}
                            >
                              {formatSigned(live.quote.changePercent)}%
                            </span>
                            <div
                              className={`text-[11px] mt-0.5 ${getMoveTextClass(
                                live.quote.change,
                                redUp
                              )}`}
                            >
                              {formatSigned(live.quote.change)}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 hidden sm:table-cell">
                        <div className="flex justify-center">
                          {live ? (
                            <Sparkline
                              values={live.sparkline}
                              positive={live.quote.change >= 0}
                              redUp={redUp}
                            />
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-center">
                        {live ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                              live.technicalRating.code,
                              redUp
                            )}`}
                          >
                            {live.technicalRating.labelZh}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveWatchlist(w);
                        }}
                      >
                        <button
                          className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                          title="從自選股移除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
