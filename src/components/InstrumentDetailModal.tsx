import React, { useEffect, useState } from 'react';
import {
  BellPlus,
  Download,
  FileText,
  Flame,
  GitBranch,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Scale,
  ShieldCheck,
  Star,
  Trash2,
  X,
  TrendingUp,
  BarChart3,
  Table2,
} from 'lucide-react';
import type {
  InstrumentDetail,
  IntradayInfo,
  MarketNote,
  PriceAlert,
  SectorJumpTarget,
} from '../types';
import {
  formatCandleTime,
  formatPrice,
  formatRawNumber,
  formatSigned,
  formatTaipeiTime,
  formatVolume,
  getDisplayCode,
  getMoveBadgeClass,
  getMoveTextClass,
  getRatingBadgeClass,
} from '../lib/format';
import { loadChartPreferences, saveChartPreferences } from '../lib/chartPrefs';
import { CandleChart } from './CandleChart';
import { IntradayPanel } from './IntradayPanel';
import { TechnicalSummaryPanel } from './TechnicalSummaryPanel';

const INTRADAY_KEYS = new Set(['30s', '1min', '2min', '3min', '5m', '10m', '15m', '30m', '1h']);

interface InstrumentDetailModalProps {
  symbol: string;
  redUp: boolean;
  isWatched: boolean;
  onClose: () => void;
  onToggleWatchlist: (item: { symbol: string; market: string; nameZh: string }) => Promise<void>;
  onCreateAlert: (payload: {
    symbol: string;
    market: string;
    nameZh: string;
    condition: 'above' | 'below';
    targetPrice: number;
    note: string;
  }) => Promise<void>;
  onCreateNote: (payload: {
    symbol: string;
    title: string;
    content: string;
    sentiment: 'bullish' | 'neutral' | 'bearish';
    eventDate: string;
  }) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onJumpToSector?: (target: SectorJumpTarget) => void;
  notes: MarketNote[];
  alerts: PriceAlert[];
}

export const InstrumentDetailModal: React.FC<InstrumentDetailModalProps> = ({
  symbol,
  redUp,
  isWatched,
  onClose,
  onToggleWatchlist,
  onCreateAlert,
  onCreateNote,
  onDeleteNote,
  onJumpToSector,
  notes,
  alerts,
}) => {
  const [detail, setDetail] = useState<InstrumentDetail | null>(null);
  const [rangeKey, setRangeKey] = useState<string>(() => loadChartPreferences().rangeKey);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [manualTick, setManualTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'technical' | 'history' | 'notes'>(
    'overview'
  );
  const [showOrderBook, setShowOrderBook] = useState(true);

  // Quick alert form
  const [alertCond, setAlertCond] = useState<'above' | 'below'>('above');
  const [alertPrice, setAlertPrice] = useState('');
  const [alertNote, setAlertNote] = useState('');
  const [savingAlert, setSavingAlert] = useState(false);

  // Quick note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSentiment, setNoteSentiment] = useState<'bullish' | 'neutral' | 'bearish'>('bullish');
  const [savingNote, setSavingNote] = useState(false);

  const pollIntervalMs =
    rangeKey === '30s' ? 5000 : INTRADAY_KEYS.has(rangeKey) ? 15000 : 30000;

  const handleRangeChange = (next: string) => {
    setRangeKey(next);
    saveChartPreferences({ rangeKey: next });
  };

  useEffect(() => {
    let cancelled = false;

    const loadDetail = async (silent: boolean) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      } else {
        setRefreshing(true);
      }
      try {
        const res = await fetch(`/api/instruments/${encodeURIComponent(symbol)}?range=${rangeKey}`);
        if (!res.ok) throw new Error('無法取得該標的資料');
        const data: InstrumentDetail = await res.json();
        if (!cancelled) {
          setDetail(data);
          setAlertPrice((prev) => prev || String(data.quote.price));
        }
      } catch (err) {
        if (!cancelled && !silent) {
          setError(err instanceof Error ? err.message : '載入失敗');
        }
      } finally {
        if (!cancelled) {
          if (!silent) setLoading(false);
          setRefreshing(false);
        }
      }
    };

    loadDetail(manualTick > 0);

    // 盤中全自動即時更新：30s 每 5 秒、分 K 每 15 秒、日／週線每 30 秒（背景靜默更新不重設縮放）
    const pollTimer = autoRefresh
      ? window.setInterval(() => loadDetail(true), pollIntervalMs)
      : null;

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [symbol, rangeKey, autoRefresh, pollIntervalMs, manualTick]);

  const symbolNotes = notes.filter((n) => n.symbol === symbol);
  const symbolAlerts = alerts.filter((a) => a.symbol === symbol);

  const exportCsv = () => {
    if (!detail) return;
    const header = '時間,開盤,最高,最低,收盤,成交量\n';
    const rows = [...detail.candles]
      .reverse()
      .map((c) => `${formatCandleTime(c.time)},${c.open},${c.high},${c.low},${c.close},${c.volume}`)
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detail.symbol.replace(':', '_')}_historical_${rangeKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const num = Number(alertPrice);
    if (!Number.isFinite(num) || num <= 0) return;
    setSavingAlert(true);
    try {
      await onCreateAlert({
        symbol: detail.symbol,
        market: detail.market,
        nameZh: detail.nameZh,
        condition: alertCond,
        targetPrice: num,
        note: alertNote.trim().slice(0, 200),
      });
      setAlertNote('');
    } finally {
      setSavingAlert(false);
    }
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteTitle.trim() || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      await onCreateNote({
        symbol: detail.symbol,
        title: noteTitle.trim().slice(0, 120),
        content: noteContent.trim().slice(0, 2000),
        sentiment: noteSentiment,
        eventDate: new Date().toISOString().slice(0, 10),
      });
      setNoteTitle('');
      setNoteContent('');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-7xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-slate-800 text-amber-300 border border-slate-700">
                {detail?.market === 'TW' ? '台股' : detail?.market === 'US' ? '美股' : '匯率'}
              </span>
              <span className="text-xs text-slate-400">
                {detail?.exchangeZh || '載入中…'} · {detail?.sectorZh}
              </span>
              {detail?.quote.dataSource === 'reference' && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                  離線參考資料
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-1 flex items-baseline gap-2.5">
              <span>{detail?.nameZh || symbol}</span>
              <span className="text-sm font-mono text-slate-400">{getDisplayCode(symbol)}</span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {detail && (
              <button
                onClick={() =>
                  onToggleWatchlist({
                    symbol: detail.symbol,
                    market: detail.market,
                    nameZh: detail.nameZh,
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isWatched
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isWatched ? 'fill-amber-400 text-amber-400' : ''}`} />
                {isWatched ? '已在自選股' : '加入自選股'}
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="關閉詳情"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          {detail && (
            <>
              {/* Quote Price + Key Stats */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-5">
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <span className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-white">
                      {formatRawNumber(detail.quote.price)}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{detail.currency}</span>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-sm font-mono tabular-nums font-semibold ${getMoveBadgeClass(
                        detail.quote.change,
                        redUp
                      )}`}
                    >
                      {formatSigned(detail.quote.change)} ({formatSigned(detail.quote.changePercent)}%)
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1.5 flex flex-wrap items-center gap-2.5">
                    <span>更新：{formatTaipeiTime(detail.quote.updatedAt)}</span>
                    <button
                      onClick={() => setAutoRefresh((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${
                        autoRefresh
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                      title="點擊切換自動更新開關"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          autoRefresh ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                        }`}
                      />
                      {autoRefresh ? `自動更新 ${pollIntervalMs / 1000}s` : '已暫停自動更新'}
                    </button>
                    <button
                      onClick={() => setManualTick((n) => n + 1)}
                      disabled={refreshing}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-500 text-[11px]"
                      title="立即刷新最新即時報價"
                    >
                      <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
                      刷新
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getRatingBadgeClass(
                        detail.technical.overall.code,
                        redUp
                      )}`}
                    >
                      技術總評：{detail.technical.overall.labelZh}
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-slate-400">昨收 / 今開</div>
                    <div className="font-mono tabular-nums text-slate-100 mt-1 font-medium">
                      {formatRawNumber(detail.quote.prevClose)} / {formatRawNumber(detail.quote.open)}
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-slate-400">當日區間</div>
                    <div className="font-mono tabular-nums text-slate-100 mt-1 font-medium">
                      {formatRawNumber(detail.quote.dayLow)} - {formatRawNumber(detail.quote.dayHigh)}
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-slate-400">52 週區間</div>
                    <div className="font-mono tabular-nums text-slate-100 mt-1 font-medium">
                      {detail.quote.fiftyTwoWeekLow
                        ? `${formatRawNumber(detail.quote.fiftyTwoWeekLow)} - ${formatRawNumber(
                            detail.quote.fiftyTwoWeekHigh
                          )}`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-slate-400">成交量</div>
                    <div className="font-mono tabular-nums text-slate-100 mt-1 font-medium">
                      {formatVolume(detail.quote.volume)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Moomoo 風格：所屬官方行業 / 概念板塊 / 產業鏈雙向跳轉列 */}
              {detail.category !== 'index' && detail.category !== 'fx' && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                  <span className="text-slate-500 font-medium mr-0.5">所屬分類：</span>
                  {detail.industryZh && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToSector?.({
                          dimension: 'industries',
                          market: detail.market === 'TW' ? 'TW' : 'US',
                          boardId: `${detail.market}:${detail.industryZh}`,
                          viewMode: 'heatmap',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 font-semibold transition-colors"
                      title="點擊跳轉至該官方行業板塊熱力圖與同業比較"
                    >
                      <Layers className="w-3 h-3" />
                      {detail.sectorZh} › {detail.industryZh}
                    </button>
                  )}
                  {(detail.concepts || []).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        onJumpToSector?.({
                          dimension: 'concepts',
                          market: 'ALL',
                          boardId: c.id,
                          viewMode: 'heatmap',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 font-semibold transition-colors"
                      title="點擊查看該熱門概念板塊全部成分股"
                    >
                      <Flame className="w-3 h-3" />
                      {c.nameZh}
                    </button>
                  ))}
                  {(detail.industryChains || []).map((ch) => (
                    <button
                      key={`${ch.chainId}:${ch.stageKey}`}
                      type="button"
                      onClick={() =>
                        onJumpToSector?.({
                          dimension: 'chains',
                          chainId: ch.chainId,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold transition-colors"
                      title="點擊檢視該產業鏈上／中／下游圖譜"
                    >
                      <GitBranch className="w-3 h-3" />
                      {ch.chainNameZh}（{ch.stageLabelZh}）
                    </button>
                  ))}
                </div>
              )}

              {/* Detail Tabs + 右側盤口收合開關 */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-800">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {[
                    { id: 'overview', label: '總覽與 K 線圖', icon: TrendingUp },
                    { id: 'technical', label: '技術分析摘要', icon: BarChart3 },
                    { id: 'history', label: '歷史數據與匯出', icon: Table2 },
                    {
                      id: 'notes',
                      label: `我的筆記與警示 (${symbolNotes.length + symbolAlerts.length})`,
                      icon: FileText,
                    },
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setActiveTab(t.id as any)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                          activeTab === t.id
                            ? 'border-amber-400 text-amber-300'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'overview' &&
                  detail.market !== 'FX' &&
                  detail.category !== 'index' && (
                    <button
                      type="button"
                      onClick={() => setShowOrderBook((v) => !v)}
                      className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 mb-1 rounded-lg border text-xs font-semibold shrink-0 transition-colors ${
                        showOrderBook
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                      title={showOrderBook ? '收合右側五檔與成交明細，展開全寬 K 線圖' : '展開右側即時五檔與逐筆成交明細'}
                    >
                      {showOrderBook ? (
                        <>
                          <PanelRightClose className="w-3.5 h-3.5" />
                          收合盤口
                        </>
                      ) : (
                        <>
                          <PanelRightOpen className="w-3.5 h-3.5" />
                          {detail.market === 'TW' ? '展開五檔盤口' : '展開即時盤口'}
                        </>
                      )}
                    </button>
                  )}
              </div>

              {/* Tab Content */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* 桌機版：左 8 欄 K 線圖 ＋ 右 4 欄常駐五檔／逐筆明細；手機版自動上下堆疊 */}
                  <div
                    className={
                      showOrderBook && detail.market !== 'FX' && detail.category !== 'index'
                        ? 'grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch'
                        : 'space-y-4'
                    }
                  >
                    <div
                      className={
                        showOrderBook && detail.market !== 'FX' && detail.category !== 'index'
                          ? 'lg:col-span-8 min-w-0'
                          : ''
                      }
                    >
                      <CandleChart
                        candles={detail.candles}
                        technical={detail.technical}
                        redUp={redUp}
                        tvSymbol={detail.tvSymbol}
                        rangeKey={rangeKey}
                        onRangeChange={handleRangeChange}
                        loading={loading}
                        intradayNoteZh={detail.intradayNoteZh}
                      />
                    </div>

                    {showOrderBook && detail.market !== 'FX' && detail.category !== 'index' && (
                      <div className="lg:col-span-4 min-w-0">
                        <IntradayPanel
                          symbol={detail.symbol}
                          market={detail.market}
                          redUp={redUp}
                          autoRefresh={autoRefresh}
                          layout="sidebar"
                          onLiveQuoteTick={(live: IntradayInfo) => {
                            if (!live.price || live.price <= 0) return;
                            setDetail((prev) => {
                              if (!prev || prev.symbol !== live.symbol) return prev;
                              return {
                                ...prev,
                                quote: {
                                  ...prev.quote,
                                  price: live.price ?? prev.quote.price,
                                  prevClose: live.prevClose ?? prev.quote.prevClose,
                                  change: live.change ?? prev.quote.change,
                                  changePercent: live.changePercent ?? prev.quote.changePercent,
                                  open: live.open ?? prev.quote.open,
                                  dayHigh: live.high ?? prev.quote.dayHigh,
                                  dayLow: live.low ?? prev.quote.dayLow,
                                  volume:
                                    live.volumeShares && live.volumeShares > 0
                                      ? live.volumeShares
                                      : prev.quote.volume,
                                  updatedAt: live.updatedAt || prev.quote.updatedAt,
                                },
                              };
                            });
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Pro Insights: Fair Value Range + 5D Financial Health + Piotroski F-Score */}
                  {detail.proInsights &&
                    (detail.proInsights.fairValue || detail.proInsights.health) && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs">
                        {/* Fair Value Multi-Model Card */}
                        {detail.proInsights.fairValue && (
                          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
                                  <Scale className="w-4 h-4 text-amber-400" />
                                  公允價值估值區間 (Fair Value)
                                  {detail.proInsights.fairValue.valuationProfileZh && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[10px] font-semibold">
                                      {detail.proInsights.fairValue.valuationProfileZh}
                                    </span>
                                  )}
                                  {detail.proInsights.fairValue.isSingleModel && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-semibold">
                                      僅 1 模型・參考度低
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  綜合 {detail.proInsights.fairValue.fairValueModelCount}{' '}
                                  項估值模型推算 · 不確定度：
                                  <span className="text-slate-200">
                                    {detail.proInsights.fairValue.fairValueUncertaintyZh}
                                  </span>
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-lg border font-bold whitespace-nowrap ${
                                  detail.proInsights.fairValue.fairValueUpsidePct >= 5
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                    : detail.proInsights.fairValue.fairValueUpsidePct <= -5
                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                }`}
                              >
                                {detail.proInsights.fairValue.fairValueLabelZh}{' '}
                                {formatSigned(detail.proInsights.fairValue.fairValueUpsidePct)}%
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                                <div className="text-[10px] font-sans text-slate-400">保守估值下緣</div>
                                <div className="text-slate-200 font-semibold mt-0.5">
                                  {formatRawNumber(detail.proInsights.fairValue.fairValueLow)}
                                </div>
                              </div>
                              <div className="bg-slate-900/80 border border-amber-500/35 rounded-lg p-2">
                                <div className="text-[10px] font-sans text-amber-300">模型均值公允價</div>
                                <div className="text-amber-200 font-bold mt-0.5">
                                  {formatRawNumber(detail.proInsights.fairValue.fairValue)}
                                </div>
                              </div>
                              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                                <div className="text-[10px] font-sans text-slate-400">樂觀估值上緣</div>
                                <div className="text-slate-200 font-semibold mt-0.5">
                                  {formatRawNumber(detail.proInsights.fairValue.fairValueHigh)}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              {detail.proInsights.fairValue.models.map((m) => (
                                <span
                                  key={m.nameZh}
                                  className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono"
                                >
                                  <span className="font-sans text-slate-400 mr-1">{m.nameZh}:</span>
                                  {formatRawNumber(m.value)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 5D Financial Health + Piotroski F-Score Card */}
                        {detail.proInsights.health && (
                          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                                  財務健康 5 維度體檢
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  拆解獲利、估值、成長、償債與動能，快速排查價值陷阱
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {detail.proInsights.piotroskiScore !== null && (
                                  <span className="px-2 py-1 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-200 font-mono font-bold">
                                    F-Score {detail.proInsights.piotroskiScore}/9
                                  </span>
                                )}
                                <span
                                  className={`px-2.5 py-1 rounded-lg border font-bold font-mono ${
                                    detail.proInsights.health.healthScore >= 4
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : detail.proInsights.health.healthScore >= 3.2
                                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                        : detail.proInsights.health.healthScore >= 2.4
                                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                          : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                  }`}
                                >
                                  {detail.proInsights.health.healthScore.toFixed(1)}/5{' '}
                                  {detail.proInsights.health.healthLabelZh}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-5 gap-1.5 text-center">
                              {[
                                { label: '獲利', val: detail.proInsights.health.breakdown.profitability },
                                { label: '估值', val: detail.proInsights.health.breakdown.value },
                                { label: '成長', val: detail.proInsights.health.breakdown.growth },
                                { label: '現金/償債', val: detail.proInsights.health.breakdown.cashflow },
                                { label: '動能', val: detail.proInsights.health.breakdown.momentum },
                              ].map((d) => {
                                const pct = d.val ? Math.min(100, (d.val / 5) * 100) : 0;
                                const barColor =
                                  !d.val
                                    ? 'bg-slate-700'
                                    : d.val >= 4
                                      ? 'bg-emerald-400'
                                      : d.val >= 3
                                        ? 'bg-sky-400'
                                        : d.val >= 2.2
                                          ? 'bg-amber-400'
                                          : 'bg-rose-400';
                                return (
                                  <div
                                    key={d.label}
                                    className="bg-slate-900/80 border border-slate-800 rounded-lg p-2 space-y-1"
                                  >
                                    <div className="text-[10px] text-slate-400 truncate">{d.label}</div>
                                    <div className="font-mono font-bold text-slate-100">
                                      {d.val !== null ? d.val.toFixed(1) : '—'}
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${barColor}`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="text-[11px] text-slate-300 bg-slate-900/70 border border-slate-800/80 rounded-lg px-3 py-2">
                              {detail.proInsights.health.diagnosticZh}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                      <div className="text-slate-400 mb-1">神奇九轉 (TD9)</div>
                      <div className="text-base font-bold text-white">
                        {detail.technical.tdSequential?.summary?.shortTagZh || '無序列'}
                      </div>
                      <div className="text-slate-400 mt-1">
                        {detail.technical.tdSequential?.summary?.actionZh || '中立觀察'}
                      </div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                      <div className="text-slate-400 mb-1">布林帶 (20, 2)</div>
                      {detail.technical.bollinger?.summary ? (
                        <>
                          <div className="text-base font-bold text-violet-300 font-mono">
                            %B {(detail.technical.bollinger.summary.percentB * 100).toFixed(1)}%
                          </div>
                          <div className="text-slate-400 mt-1 font-mono">
                            上 {formatRawNumber(detail.technical.bollinger.summary.upper)} / 下{' '}
                            {formatRawNumber(detail.technical.bollinger.summary.lower)}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-500">資料不足</div>
                      )}
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                      <div className="text-slate-400 mb-1">NX 黃藍梯子</div>
                      {detail.technical.nxRibbon?.summary ? (
                        <>
                          <div className="text-base font-bold text-sky-300">
                            {detail.technical.nxRibbon.summary.actionZh}
                          </div>
                          <div className="text-slate-400 mt-1 font-mono">
                            藍 {formatRawNumber(detail.technical.nxRibbon.summary.a)} / 黃{' '}
                            {formatRawNumber(detail.technical.nxRibbon.summary.a1)}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-500">資料不足</div>
                      )}
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                      <div className="text-slate-400 mb-1">關鍵樞軸參考 (Classic)</div>
                      {detail.technical.pivots ? (
                        <div className="font-mono tabular-nums text-slate-100 space-y-0.5">
                          <div>
                            支撐 S1：{formatRawNumber(detail.technical.pivots.classic.s1)}
                          </div>
                          <div className="text-amber-300">
                            樞軸 P：{formatRawNumber(detail.technical.pivots.classic.pivot)}
                          </div>
                          <div>
                            壓力 R1：{formatRawNumber(detail.technical.pivots.classic.r1)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-slate-500">資料不足</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'technical' && (
                <TechnicalSummaryPanel technical={detail.technical} redUp={redUp} />
              )}

              {activeTab === 'history' && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-200">
                      近期歷史交易數據（共 {detail.candles.length} 筆）
                    </span>
                    <button
                      onClick={exportCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400"
                    >
                      <Download className="w-3.5 h-3.5" />
                      匯出 CSV
                    </button>
                  </div>
                  <div className="max-h-[420px] overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-slate-900 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-medium">日期</th>
                          <th className="text-right px-3 py-2.5 font-medium">開盤</th>
                          <th className="text-right px-3 py-2.5 font-medium">最高</th>
                          <th className="text-right px-3 py-2.5 font-medium">最低</th>
                          <th className="text-right px-3 py-2.5 font-medium">收盤</th>
                          <th className="text-right px-4 py-2.5 font-medium">成交量</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                        {[...detail.candles]
                          .reverse()
                          .slice(0, 60)
                          .map((c) => {
                            const diff = c.close - c.open;
                            return (
                              <tr key={String(c.time)} className="hover:bg-slate-800/30">
                                <td className="px-4 py-2 text-slate-300">{formatCandleTime(c.time)}</td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {formatRawNumber(c.open)}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {formatRawNumber(c.high)}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {formatRawNumber(c.low)}
                                </td>
                                <td
                                  className={`px-3 py-2 text-right font-semibold ${getMoveTextClass(
                                    diff,
                                    redUp
                                  )}`}
                                >
                                  {formatRawNumber(c.close)}
                                </td>
                                <td className="px-4 py-2 text-right text-slate-400">
                                  {formatVolume(c.volume)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'notes' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Quick Price Alert */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                    <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <BellPlus className="w-4 h-4 text-amber-400" />
                      設定此標的到價警示
                    </h4>
                    <form onSubmit={handleAlertSubmit} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-slate-400 mb-1">觸發條件</label>
                          <select
                            value={alertCond}
                            onChange={(e) => setAlertCond(e.target.value as 'above' | 'below')}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                          >
                            <option value="above">漲破（高於目標價）</option>
                            <option value="below">跌破（低於目標價）</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">
                            目標價 ({detail.currency})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            required
                            value={alertPrice}
                            onChange={(e) => setAlertPrice(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">備註（選填）</label>
                        <input
                          type="text"
                          maxLength={200}
                          placeholder="例如：回測季線分批佈局"
                          value={alertNote}
                          onChange={(e) => setAlertNote(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingAlert}
                        className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 disabled:opacity-50"
                      >
                        {savingAlert ? '儲存中…' : '新增價格警示'}
                      </button>
                    </form>

                    {symbolAlerts.length > 0 && (
                      <div className="pt-2 border-t border-slate-800 space-y-1.5">
                        <div className="text-[11px] text-slate-400">已設定警示</div>
                        {symbolAlerts.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between text-xs bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"
                          >
                            <span>
                              {a.condition === 'above' ? '漲破' : '跌破'}{' '}
                              <strong className="font-mono text-amber-300">
                                {formatPrice(a.targetPrice, detail.currency)}
                              </strong>
                            </span>
                            <span className="text-slate-400 truncate max-w-[160px]">{a.note}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Investment Note */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                    <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-sky-400" />
                      新增個人研究筆記
                    </h4>
                    <form onSubmit={handleNoteSubmit} className="space-y-3 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          required
                          maxLength={120}
                          placeholder="筆記標題（例：法說會重點）"
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                        />
                        <select
                          value={noteSentiment}
                          onChange={(e) =>
                            setNoteSentiment(e.target.value as 'bullish' | 'neutral' | 'bearish')
                          }
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-slate-100"
                        >
                          <option value="bullish">偏多看待</option>
                          <option value="neutral">中性觀察</option>
                          <option value="bearish">偏空警戒</option>
                        </select>
                      </div>
                      <textarea
                        required
                        rows={3}
                        maxLength={2000}
                        placeholder="記錄進出場邏輯、支撐壓力位或財報觀察…"
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={savingNote}
                        className="w-full py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-50"
                      >
                        {savingNote ? '儲存中…' : '儲存研究筆記'}
                      </button>
                    </form>

                    {symbolNotes.length > 0 && (
                      <div className="pt-2 border-t border-slate-800 space-y-2 max-h-48 overflow-y-auto">
                        {symbolNotes.map((n) => (
                          <div
                            key={n.id}
                            className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-100">{n.title}</span>
                              <button
                                onClick={() => onDeleteNote(n.id)}
                                className="text-slate-500 hover:text-rose-400"
                                title="刪除筆記"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-slate-400 mt-1 whitespace-pre-wrap">{n.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {loading && !detail && (
            <div className="py-16 text-center text-sm text-slate-400">
              正在載入台美股報價與技術分析資料…
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
