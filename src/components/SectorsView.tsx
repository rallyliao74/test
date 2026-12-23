import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Flame,
  GitBranch,
  Grid2x2,
  Layers,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import type {
  SectorBoardSummary,
  SectorJumpTarget,
  SectorStockRow,
  SectorsOverviewResponse,
} from '../types';
import {
  formatRawNumber,
  formatSigned,
  formatTaipeiTime,
  getMoveTextClass,
  getRatingBadgeClass,
} from '../lib/format';
import { computeSquarifiedTreemap, getHeatmapTileStyle } from '../lib/treemap';

type DimensionTab = 'industries' | 'sectors' | 'concepts' | 'chains';
type ViewMode = 'heatmap' | 'grid' | 'list';
type MarketScope = 'ALL' | 'TW' | 'US';
type TimeframeKey = '1d' | '5d' | '20d' | '60d' | 'ytd';
type SizeMetric = 'marketCap' | 'turnover';
type BoardSortKey = 'changeDesc' | 'changeAsc' | 'marketCap' | 'turnover' | 'advanceRatio';
type StockSortKey = 'changePercent' | 'marketCapUsdB' | 'turnoverUsdM' | 'pe' | 'fairValueUpsidePct';

interface SectorsViewProps {
  redUp: boolean;
  watchlistSymbols: Set<string>;
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (item: { symbol: string; market: string; nameZh: string }) => void;
  jumpTarget?: SectorJumpTarget | null;
  onJumpConsumed?: () => void;
}

function getBoardChange(board: SectorBoardSummary, tf: TimeframeKey): number {
  switch (tf) {
    case '5d':
      return board.change5d ?? board.change1d;
    case '20d':
      return board.change20d ?? board.change1d;
    case '60d':
      return board.change60d ?? board.change1d;
    case 'ytd':
      return board.changeYtd ?? board.change1d;
    default:
      return board.change1d;
  }
}

function getStockChange(stock: SectorStockRow, tf: TimeframeKey): number {
  switch (tf) {
    case '5d':
      return stock.return1w ?? stock.changePercent;
    case '20d':
      return stock.return1m ?? stock.changePercent;
    case '60d':
      return stock.return3m ?? stock.changePercent;
    case 'ytd':
      return stock.returnYtd ?? stock.changePercent;
    default:
      return stock.changePercent;
  }
}

function formatUsdB(val: number): string {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1000) return `$${(val / 1000).toFixed(2)}T`;
  if (val >= 10) return `$${val.toFixed(0)}B`;
  return `$${val.toFixed(1)}B`;
}

function formatTurnoverUsdM(val: number): string {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1000) return `$${(val / 1000).toFixed(2)}B`;
  return `$${val.toFixed(0)}M`;
}

export const SectorsView: React.FC<SectorsViewProps> = ({
  redUp,
  watchlistSymbols,
  onSelectSymbol,
  onToggleWatchlist,
  jumpTarget,
  onJumpConsumed,
}) => {
  const [data, setData] = useState<SectorsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Moomoo 控制項狀態
  const [dimension, setDimension] = useState<DimensionTab>('industries');
  const [viewMode, setViewMode] = useState<ViewMode>('heatmap');
  const [marketScope, setMarketScope] = useState<MarketScope>('ALL');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('1d');
  const [sizeMetric, setSizeMetric] = useState<SizeMetric>('marketCap');
  const [tileLimit, setTileLimit] = useState<number>(30);
  const [boardSort, setBoardSort] = useState<BoardSortKey>('changeDesc');
  const [searchQuery, setSearchQuery] = useState('');

  // 互動鑽取與成分股明細狀態
  const [drillBoardId, setDrillBoardId] = useState<string | null>(null);
  const [selectedListBoardId, setSelectedListBoardId] = useState<string | null>(null);
  const [selectedChainId, setSelectedChainId] = useState<string>('ai-semiconductor-chain');
  const [stockSort, setStockSort] = useState<StockSortKey>('marketCapUsdB');
  const [stockSortAsc, setStockSortAsc] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/sectors/overview');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: SectorsOverviewResponse = await res.json();
      setData(json);
    } catch (err) {
      console.error('Failed to load sectors overview:', err);
      setError('無法載入板塊與產業鏈資料，請稍後重試。');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 60000);
    return () => clearInterval(timer);
  }, []);

  // 接收來自個股詳情頁或總覽頁的反向跳轉指令
  useEffect(() => {
    if (!jumpTarget || !data) return;
    setDimension(jumpTarget.dimension);
    if (jumpTarget.market) setMarketScope(jumpTarget.market);
    if (jumpTarget.viewMode) setViewMode(jumpTarget.viewMode);
    if (jumpTarget.dimension === 'chains' && jumpTarget.chainId) {
      setSelectedChainId(jumpTarget.chainId);
    } else if (jumpTarget.boardId) {
      setDrillBoardId(jumpTarget.boardId);
      setSelectedListBoardId(jumpTarget.boardId);
    }
    onJumpConsumed?.();
  }, [jumpTarget, data, onJumpConsumed]);

  // 取得目前維度與市場過濾後的板塊列表
  const filteredBoards = useMemo<SectorBoardSummary[]>(() => {
    if (!data) return [];
    let list: SectorBoardSummary[] = [];
    if (dimension === 'industries') {
      list = data.industries.filter((b) =>
        marketScope === 'ALL' ? true : b.market === marketScope
      );
    } else if (dimension === 'sectors') {
      if (marketScope === 'ALL') {
        list = data.sectors;
      } else {
        // 依單一市場動態即時重算 11 大主板塊統計
        const bySector = new Map<string, SectorStockRow[]>();
        for (const s of Object.values(data.stockMap)) {
          if (s.market !== marketScope) continue;
          const k = s.sectorZh || '其他';
          if (!bySector.has(k)) bySector.set(k, []);
          bySector.get(k)!.push(s);
        }
        list = [...bySector.entries()].map(([nameZh, stocks]) => {
          let adv = 0;
          let flat = 0;
          let dec = 0;
          let cap = 0;
          let turn = 0;
          let chg1dNum = 0;
          let chg5dNum = 0;
          let chg20dNum = 0;
          let chg60dNum = 0;
          let chgYtdNum = 0;
          for (const st of stocks) {
            if (st.changePercent > 0.01) adv++;
            else if (st.changePercent < -0.01) dec++;
            else flat++;
            const w = Math.max(0.1, st.marketCapUsdB);
            cap += st.marketCapUsdB;
            turn += st.turnoverUsdM;
            chg1dNum += st.changePercent * w;
            chg5dNum += (st.return1w ?? st.changePercent) * w;
            chg20dNum += (st.return1m ?? st.changePercent) * w;
            chg60dNum += (st.return3m ?? st.changePercent) * w;
            chgYtdNum += (st.returnYtd ?? st.changePercent) * w;
          }
          const den = stocks.reduce((acc, st) => acc + Math.max(0.1, st.marketCapUsdB), 0) || 1;
          const byChg = [...stocks].sort((a, b) => b.changePercent - a.changePercent);
          const byCap = [...stocks].sort((a, b) => b.marketCapUsdB - a.marketCapUsdB);
          return {
            id: `sector:${marketScope}:${nameZh}`,
            nameZh,
            parentSectorZh: nameZh,
            market: marketScope,
            tagZh: null,
            descriptionZh: null,
            stockCount: stocks.length,
            advancers: adv,
            unchanged: flat,
            decliners: dec,
            advanceRatio: stocks.length ? Number(((adv / stocks.length) * 100).toFixed(1)) : 0,
            change1d: Number((chg1dNum / den).toFixed(2)),
            change5d: Number((chg5dNum / den).toFixed(2)),
            change20d: Number((chg20dNum / den).toFixed(2)),
            change60d: Number((chg60dNum / den).toFixed(2)),
            changeYtd: Number((chgYtdNum / den).toFixed(2)),
            totalMarketCapUsdB: Number(cap.toFixed(1)),
            totalTurnoverUsdM: Number(turn.toFixed(1)),
            leaders: byChg.slice(0, 3).map((s) => ({
              symbol: s.symbol,
              code: s.code,
              nameZh: s.nameZh,
              market: s.market,
              price: s.price,
              changePercent: s.changePercent,
            })),
            laggards: [...byChg].reverse().slice(0, 2).map((s) => ({
              symbol: s.symbol,
              code: s.code,
              nameZh: s.nameZh,
              market: s.market,
              price: s.price,
              changePercent: s.changePercent,
            })),
            symbols: byCap.map((s) => s.symbol),
          };
        });
      }
    } else if (dimension === 'concepts') {
      list = data.concepts.filter((b) => {
        if (marketScope === 'ALL') return true;
        return b.symbols.some((sym) => data.stockMap[sym]?.market === marketScope);
      });
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((b) => {
        if (b.nameZh.toLowerCase().includes(q) || b.parentSectorZh.toLowerCase().includes(q)) {
          return true;
        }
        return b.symbols.some((sym) => {
          const st = data.stockMap[sym];
          return (
            st &&
            (st.nameZh.toLowerCase().includes(q) || st.code.toLowerCase().includes(q))
          );
        });
      });
    }

    return [...list].sort((a, b) => {
      switch (boardSort) {
        case 'changeAsc':
          return getBoardChange(a, timeframe) - getBoardChange(b, timeframe);
        case 'marketCap':
          return b.totalMarketCapUsdB - a.totalMarketCapUsdB;
        case 'turnover':
          return b.totalTurnoverUsdM - a.totalTurnoverUsdM;
        case 'advanceRatio':
          return b.advanceRatio - a.advanceRatio;
        default:
          return getBoardChange(b, timeframe) - getBoardChange(a, timeframe);
      }
    });
  }, [data, dimension, marketScope, searchQuery, boardSort, timeframe]);

  // 當前選中（鑽取或雙欄聯動）的板塊
  const activeBoard = useMemo<SectorBoardSummary | null>(() => {
    if (!filteredBoards.length) return null;
    const targetId = viewMode === 'list' ? selectedListBoardId || drillBoardId : drillBoardId;
    if (targetId) {
      const exact = filteredBoards.find((b) => b.id === targetId);
      if (exact) return exact;
      // 模糊匹配（例如從個股跳轉進來的行業名稱）
      const byName = filteredBoards.find(
        (b) => b.nameZh === targetId || b.id.endsWith(`:${targetId}`)
      );
      if (byName) return byName;
    }
    return viewMode === 'list' ? filteredBoards[0] : null;
  }, [filteredBoards, drillBoardId, selectedListBoardId, viewMode]);

  // 展開某板塊之成分股（依市場過濾＋排序）
  const activeBoardStocks = useMemo<SectorStockRow[]>(() => {
    if (!data || !activeBoard) return [];
    const list = activeBoard.symbols
      .map((sym) => data.stockMap[sym])
      .filter((s): s is SectorStockRow => {
        if (!s) return false;
        if (dimension === 'concepts' && marketScope !== 'ALL') {
          return s.market === marketScope;
        }
        return true;
      });

    return [...list].sort((a, b) => {
      const av =
        stockSort === 'changePercent'
          ? getStockChange(a, timeframe)
          : (a[stockSort] ?? -999999);
      const bv =
        stockSort === 'changePercent'
          ? getStockChange(b, timeframe)
          : (b[stockSort] ?? -999999);
      return stockSortAsc ? av - bv : bv - av;
    });
  }, [data, activeBoard, dimension, marketScope, stockSort, stockSortAsc, timeframe]);

  // Treemap 計算（Layer 1：全板塊熱力圖 / Layer 2：鑽取單一板塊成分股熱力圖）
  const boardTreemapRects = useMemo(() => {
    const sliced = [...filteredBoards]
      .sort((a, b) =>
        sizeMetric === 'marketCap'
          ? b.totalMarketCapUsdB - a.totalMarketCapUsdB
          : b.totalTurnoverUsdM - a.totalTurnoverUsdM
      )
      .slice(0, tileLimit);
    return computeSquarifiedTreemap(
      sliced.map((b) => ({
        id: b.id,
        weight:
          sizeMetric === 'marketCap'
            ? Math.max(1, b.totalMarketCapUsdB)
            : Math.max(1, b.totalTurnoverUsdM),
        data: b,
      })),
      1.75
    );
  }, [filteredBoards, sizeMetric, tileLimit]);

  const stockTreemapRects = useMemo(() => {
    if (!activeBoard) return [];
    const sliced = [...activeBoardStocks]
      .sort((a, b) =>
        sizeMetric === 'marketCap'
          ? b.marketCapUsdB - a.marketCapUsdB
          : b.turnoverUsdM - a.turnoverUsdM
      )
      .slice(0, 48);
    return computeSquarifiedTreemap(
      sliced.map((s) => ({
        id: s.symbol,
        weight:
          sizeMetric === 'marketCap'
            ? Math.max(0.2, s.marketCapUsdB)
            : Math.max(0.2, s.turnoverUsdM),
        data: s,
      })),
      1.75
    );
  }, [activeBoard, activeBoardStocks, sizeMetric]);

  const activeChain = useMemo(() => {
    if (!data?.chains.length) return null;
    return data.chains.find((c) => c.id === selectedChainId) || data.chains[0];
  }, [data, selectedChainId]);

  const handleSortStock = (key: StockSortKey) => {
    if (stockSort === key) setStockSortAsc((v) => !v);
    else {
      setStockSort(key);
      setStockSortAsc(false);
    }
  };

  const tfLabelMap: Record<TimeframeKey, string> = {
    '1d': '當日',
    '5d': '5日',
    '20d': '20日',
    '60d': '60日',
    ytd: 'YTD',
  };

  if (loading && !data) {
    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
        <RefreshCw className="w-7 h-7 text-amber-400 animate-spin mx-auto" />
        <p className="text-sm text-slate-200 font-semibold">
          正在自動同步證交所 33 官方產業、美股 GICS 11 大板塊與產業鏈即時行情...
        </p>
        <p className="text-xs text-slate-400">首次載入會即時彙整全市場約 1,000 檔台美股，請稍候數秒</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-slate-900/90 border border-rose-500/40 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm text-rose-300 font-semibold">{error}</p>
        <button
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400"
        >
          重新載入
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 頂部主控台（Moomoo 分類觀賞中心） */}
      <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                板塊熱力圖與產業鏈（Moomoo 觀賞模式）
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              自動收錄台股{' '}
              <span className="text-slate-200 font-semibold">{data?.twCount ?? 0}</span> 檔（證交所官方{' '}
              <span className="text-amber-300 font-semibold">{data?.twIndustryCount ?? 0}</span> 大產業）＋
              美股 <span className="text-slate-200 font-semibold">{data?.usCount ?? 0}</span> 檔（GICS 11 大板塊），共{' '}
              <span className="text-slate-200 font-semibold">{data?.totalStocks ?? 0}</span> 家公司自動分類
            </p>
          </div>

          <div className="flex items-center gap-2">
            {data?.updatedAt && (
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                更新：{formatTaipeiTime(data.updatedAt)}
              </span>
            )}
            <button
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 font-medium disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              重新整理
            </button>
          </div>
        </div>

        {/* 第一排：四大分類維度 ＋ 市場切換 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'industries', label: '行業板塊', icon: LayoutGrid },
                { id: 'sectors', label: '11 大主板塊', icon: Layers },
                { id: 'concepts', label: `概念板塊 (${data?.concepts.length ?? 12})`, icon: Flame },
                { id: 'chains', label: '產業鏈圖譜', icon: GitBranch },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = dimension === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setDimension(tab.id);
                    setDrillBoardId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                      : 'bg-slate-950/70 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {dimension !== 'chains' && (
            <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 rounded-xl p-1">
              {(
                [
                  { id: 'ALL', label: '台＋美全部' },
                  { id: 'TW', label: '台股 (證交所)' },
                  { id: 'US', label: '美股 (GICS)' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setMarketScope(m.id);
                    setDrillBoardId(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    marketScope === m.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 第二排（非產業鏈時）：觀賞模式切換 ＋ 熱力圖／排序／週期自訂工具列 */}
        {dimension !== 'chains' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/60">
            {/* 左：三大觀賞模式（比照 Moomoo 左上角圖示切換） */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
                {(
                  [
                    { id: 'heatmap', label: '熱力圖', icon: LayoutGrid },
                    { id: 'grid', label: '卡片牆', icon: Grid2x2 },
                    { id: 'list', label: '排行聯動', icon: List },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <button
                      key={mode.id}
                      onClick={() => setViewMode(mode.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        viewMode === mode.id
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {/* 週期切換（比照 Moomoo Heat Map 自訂週期） */}
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
                {(['1d', '5d', '20d', '60d', 'ytd'] as TimeframeKey[]).map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      timeframe === tf
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tfLabelMap[tf]}
                  </button>
                ))}
              </div>
            </div>

            {/* 右：面積依據／數量 或 排序＋搜尋 */}
            <div className="flex flex-wrap items-center gap-2">
              {viewMode === 'heatmap' ? (
                <>
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-[11px]">
                    <button
                      onClick={() => setSizeMetric('marketCap')}
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        sizeMetric === 'marketCap' ? 'bg-slate-700 text-white' : 'text-slate-400'
                      }`}
                    >
                      面積：總市值
                    </button>
                    <button
                      onClick={() => setSizeMetric('turnover')}
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        sizeMetric === 'turnover' ? 'bg-slate-700 text-white' : 'text-slate-400'
                      }`}
                    >
                      面積：成交額
                    </button>
                  </div>
                  {!drillBoardId && (
                    <select
                      value={tileLimit}
                      onChange={(e) => setTileLimit(Number(e.target.value))}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                    >
                      <option value={15}>顯示 Top 15</option>
                      <option value={30}>顯示 Top 30</option>
                      <option value={100}>顯示全部 ({filteredBoards.length})</option>
                    </select>
                  )}
                </>
              ) : (
                <select
                  value={boardSort}
                  onChange={(e) => setBoardSort(e.target.value as BoardSortKey)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                >
                  <option value="changeDesc">排序：{tfLabelMap[timeframe]}領漲由高到低</option>
                  <option value="changeAsc">排序：{tfLabelMap[timeframe]}領跌由深到淺</option>
                  <option value="marketCap">排序：板塊總市值最大</option>
                  <option value="turnover">排序：成交額最熱絡</option>
                  <option value="advanceRatio">排序：上漲家數比最高</option>
                </select>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋板塊或成分股..."
                  className="bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 w-40 sm:w-48"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= 模式 1：Moomoo 熱力圖模式（含兩層鑽取） ================= */}
      {dimension !== 'chains' && viewMode === 'heatmap' && (
        <div className="space-y-4">
          <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3">
            {/* 麵包屑與提示 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {activeBoard ? (
                  <>
                    <button
                      onClick={() => setDrillBoardId(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      返回全部板塊
                    </button>
                    <span className="text-slate-500">/</span>
                    <span className="font-bold text-white text-sm">{activeBoard.nameZh}</span>
                    <span
                      className={`font-mono font-bold ${getMoveTextClass(
                        getBoardChange(activeBoard, timeframe),
                        redUp
                      )}`}
                    >
                      {formatSigned(getBoardChange(activeBoard, timeframe))}%
                    </span>
                    <span className="text-slate-400">
                      （共 {activeBoardStocks.length} 檔｜漲 {activeBoard.advancers} / 跌{' '}
                      {activeBoard.decliners}）
                    </span>
                  </>
                ) : (
                  <span className="text-slate-300">
                    <Sparkles className="w-3.5 h-3.5 inline text-amber-400 mr-1" />
                    點擊任一板塊色塊可<strong className="text-white">深入鑽取該板塊成分股熱力圖與明細</strong>
                  </span>
                )}
              </div>

              {/* 漲跌色階圖例 */}
              <div className="flex items-center gap-1 text-[10px] text-slate-400">
                <span>{redUp ? '跌深' : '跌深'}</span>
                {[-4.5, -2.5, -1, 0, 1, 2.5, 4.5].map((v) => {
                  const st = getHeatmapTileStyle(v, redUp);
                  return (
                    <span
                      key={v}
                      className="w-5 h-3 rounded-sm inline-block border"
                      style={{ backgroundColor: st.bg, borderColor: st.border }}
                      title={`${v > 0 ? '+' : ''}${v}%`}
                    />
                  );
                })}
                <span>強漲</span>
              </div>
            </div>

            {/* Treemap 容器 */}
            <div className="relative w-full h-[420px] sm:h-[520px] rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
              {!activeBoard
                ? boardTreemapRects.map((rect) => {
                    const b = rect.data;
                    const chg = getBoardChange(b, timeframe);
                    const style = getHeatmapTileStyle(chg, redUp);
                    const isLarge = rect.w * rect.h > 140;
                    const isMedium = rect.w * rect.h > 48;
                    const leader = b.leaders[0];
                    return (
                      <button
                        key={rect.id}
                        onClick={() => setDrillBoardId(b.id)}
                        title={`${b.nameZh} (${b.market === 'TW' ? '台股' : b.market === 'US' ? '美股' : '跨市場'}) | ${tfLabelMap[timeframe]} ${formatSigned(chg)}% | 漲 ${b.advancers} / 跌 ${b.decliners} | 市值 ${formatUsdB(b.totalMarketCapUsdB)}`}
                        style={{
                          left: `${rect.x}%`,
                          top: `${rect.y}%`,
                          width: `${rect.w}%`,
                          height: `${rect.h}%`,
                          backgroundColor: style.bg,
                          borderColor: '#020617',
                          color: style.text,
                        }}
                        className="absolute border-[1.5px] p-1.5 sm:p-2 flex flex-col justify-center items-center text-center overflow-hidden hover:brightness-125 hover:z-10 transition-all cursor-pointer group"
                      >
                        <div
                          className={`font-extrabold leading-tight truncate max-w-full ${
                            isLarge ? 'text-sm sm:text-base' : isMedium ? 'text-xs' : 'text-[10px]'
                          }`}
                        >
                          {b.nameZh}
                        </div>
                        <div
                          className={`font-mono font-bold tabular-nums mt-0.5 ${
                            isLarge ? 'text-sm sm:text-base' : 'text-[11px]'
                          }`}
                        >
                          {formatSigned(chg)}%
                        </div>
                        {isMedium && (
                          <div className="text-[10px] opacity-85 mt-0.5 truncate max-w-full">
                            {b.market === 'TW' ? '台' : b.market === 'US' ? '美' : '台美'} ·{' '}
                            {b.stockCount}檔
                          </div>
                        )}
                        {isLarge && leader && (
                          <div className="mt-1 px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-medium truncate max-w-[95%]">
                            領漲：{leader.nameZh} {formatSigned(leader.changePercent)}%
                          </div>
                        )}
                      </button>
                    );
                  })
                : stockTreemapRects.map((rect) => {
                    const s = rect.data;
                    const chg = getStockChange(s, timeframe);
                    const style = getHeatmapTileStyle(chg, redUp);
                    const isLarge = rect.w * rect.h > 130;
                    const isMedium = rect.w * rect.h > 42;
                    return (
                      <button
                        key={rect.id}
                        onClick={() => onSelectSymbol(s.symbol)}
                        title={`${s.nameZh} (${s.code}) | 現價 ${formatRawNumber(s.price)} | ${tfLabelMap[timeframe]} ${formatSigned(chg)}% | 市值 ${formatUsdB(s.marketCapUsdB)}`}
                        style={{
                          left: `${rect.x}%`,
                          top: `${rect.y}%`,
                          width: `${rect.w}%`,
                          height: `${rect.h}%`,
                          backgroundColor: style.bg,
                          borderColor: '#020617',
                          color: style.text,
                        }}
                        className="absolute border-[1.5px] p-1.5 flex flex-col justify-center items-center text-center overflow-hidden hover:brightness-125 hover:z-10 transition-all cursor-pointer"
                      >
                        <div
                          className={`font-extrabold leading-tight truncate max-w-full ${
                            isLarge ? 'text-sm sm:text-base' : isMedium ? 'text-xs' : 'text-[10px]'
                          }`}
                        >
                          {s.nameZh}
                        </div>
                        {isMedium && (
                          <div className="text-[10px] font-mono opacity-80">{s.code}</div>
                        )}
                        <div
                          className={`font-mono font-bold tabular-nums mt-0.5 ${
                            isLarge ? 'text-sm' : 'text-[11px]'
                          }`}
                        >
                          {formatSigned(chg)}%
                        </div>
                        {isLarge && (
                          <div className="text-[10px] font-mono opacity-85 mt-0.5">
                            {formatRawNumber(s.price)}
                          </div>
                        )}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* 鑽取板塊時，下方同步展開成分股詳細清單 */}
          {activeBoard && (
            <ConstituentTable
              board={activeBoard}
              stocks={activeBoardStocks}
              timeframe={timeframe}
              tfLabel={tfLabelMap[timeframe]}
              redUp={redUp}
              watchlistSymbols={watchlistSymbols}
              stockSort={stockSort}
              stockSortAsc={stockSortAsc}
              onSort={handleSortStock}
              onSelectSymbol={onSelectSymbol}
              onToggleWatchlist={onToggleWatchlist}
            />
          )}
        </div>
      )}

      {/* ================= 模式 2：Moomoo 板塊卡片牆（Grid View） ================= */}
      {dimension !== 'chains' && viewMode === 'grid' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredBoards.map((board) => {
              const chg = getBoardChange(board, timeframe);
              const isSelected = activeBoard?.id === board.id;
              const total = Math.max(1, board.stockCount);
              const advPct = (board.advancers / total) * 100;
              const flatPct = (board.unchanged / total) * 100;
              const decPct = (board.decliners / total) * 100;
              const upBarClass = redUp ? 'bg-rose-500' : 'bg-emerald-500';
              const downBarClass = redUp ? 'bg-emerald-500' : 'bg-rose-500';

              return (
                <div
                  key={board.id}
                  onClick={() => setDrillBoardId(isSelected ? null : board.id)}
                  className={`rounded-2xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-slate-800/95 border-amber-400 ring-1 ring-amber-400/40'
                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-800/60'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-white truncate">
                            {board.nameZh}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 shrink-0">
                            {board.market === 'TW' ? '台' : board.market === 'US' ? '美' : '台美'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {board.parentSectorZh} · {board.stockCount} 檔
                        </div>
                      </div>
                      <div
                        className={`text-base font-mono font-extrabold tabular-nums shrink-0 ${getMoveTextClass(
                          chg,
                          redUp
                        )}`}
                      >
                        {formatSigned(chg)}%
                      </div>
                    </div>

                    {board.descriptionZh && (
                      <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-2">
                        {board.descriptionZh}
                      </p>
                    )}

                    {/* 漲跌家數進度條（Moomoo 經典視覺） */}
                    <div className="mt-2.5 space-y-1">
                      <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800">
                        <div style={{ width: `${advPct}%` }} className={upBarClass} />
                        <div style={{ width: `${flatPct}%` }} className="bg-slate-500" />
                        <div style={{ width: `${decPct}%` }} className={downBarClass} />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                        <span>
                          漲 {board.advancers} / 平 {board.unchanged} / 跌 {board.decliners}
                        </span>
                        <span>市值 {formatUsdB(board.totalMarketCapUsdB)}</span>
                      </div>
                    </div>
                  </div>

                  {/* 領漲龍頭股快覽 */}
                  {board.leaders.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-1">
                      <div className="text-[10px] text-slate-500 font-semibold">領漲龍頭</div>
                      {board.leaders.slice(0, 2).map((ld) => (
                        <button
                          key={ld.symbol}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSymbol(ld.symbol);
                          }}
                          className="w-full flex items-center justify-between text-xs py-0.5 px-1.5 rounded hover:bg-slate-950/70 transition-colors"
                        >
                          <span className="text-slate-200 truncate">
                            {ld.nameZh}{' '}
                            <span className="text-[10px] font-mono text-slate-500">{ld.code}</span>
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${getMoveTextClass(
                              ld.changePercent,
                              redUp
                            )}`}
                          >
                            {formatSigned(ld.changePercent)}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {activeBoard && (
            <ConstituentTable
              board={activeBoard}
              stocks={activeBoardStocks}
              timeframe={timeframe}
              tfLabel={tfLabelMap[timeframe]}
              redUp={redUp}
              watchlistSymbols={watchlistSymbols}
              stockSort={stockSort}
              stockSortAsc={stockSortAsc}
              onSort={handleSortStock}
              onSelectSymbol={onSelectSymbol}
              onToggleWatchlist={onToggleWatchlist}
            />
          )}
        </div>
      )}

      {/* ================= 模式 3：Moomoo 雙欄排行聯動模式（Split List View） ================= */}
      {dimension !== 'chains' && viewMode === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 左側：板塊排行清單 */}
          <div className="lg:col-span-4 bg-slate-900/95 border border-slate-800 rounded-2xl overflow-hidden flex flex-col max-h-[680px]">
            <div className="px-3.5 py-2.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">
                板塊排行榜 ({filteredBoards.length})
              </span>
              <span className="text-slate-400">{tfLabelMap[timeframe]}加權漲跌</span>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-800/70 flex-1">
              {filteredBoards.map((board, idx) => {
                const chg = getBoardChange(board, timeframe);
                const selected = activeBoard?.id === board.id;
                return (
                  <button
                    key={board.id}
                    onClick={() => setSelectedListBoardId(board.id)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-amber-500/15 border-l-2 border-amber-400'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-slate-500 w-5">{idx + 1}</span>
                        <span className="text-xs font-bold text-white truncate">
                          {board.nameZh}
                        </span>
                        <span className="px-1 py-0.5 rounded bg-slate-800 text-[9px] text-slate-400">
                          {board.market === 'TW' ? '台' : board.market === 'US' ? '美' : '台美'}
                        </span>
                      </div>
                      <div className="pl-6 text-[10px] text-slate-400 mt-0.5">
                        {board.stockCount} 檔 · 漲 {board.advancers} / 跌 {board.decliners} · 市值{' '}
                        {formatUsdB(board.totalMarketCapUsdB)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-mono font-bold tabular-nums ${getMoveTextClass(
                          chg,
                          redUp
                        )}`}
                      >
                        {formatSigned(chg)}%
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        上漲 {board.advanceRatio}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 右側：聯動成分股明細表 */}
          <div className="lg:col-span-8">
            {activeBoard ? (
              <ConstituentTable
                board={activeBoard}
                stocks={activeBoardStocks}
                timeframe={timeframe}
                tfLabel={tfLabelMap[timeframe]}
                redUp={redUp}
                watchlistSymbols={watchlistSymbols}
                stockSort={stockSort}
                stockSortAsc={stockSortAsc}
                onSort={handleSortStock}
                onSelectSymbol={onSelectSymbol}
                onToggleWatchlist={onToggleWatchlist}
              />
            ) : (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400">
                請從左側選擇任一板塊查看成分股。
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 維度 4：Moomoo 產業鏈圖譜（上／中／下游） ================= */}
      {dimension === 'chains' && data && activeChain && (
        <div className="space-y-4">
          {/* 產業鏈快速切換列 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {data.chains.map((chain) => {
              const selected = chain.id === activeChain.id;
              return (
                <button
                  key={chain.id}
                  onClick={() => setSelectedChainId(chain.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    selected
                      ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10'
                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm text-white truncate">
                      {chain.nameZh}
                    </span>
                    <span
                      className={`font-mono text-xs font-extrabold tabular-nums ${getMoveTextClass(
                        chain.change1d,
                        redUp
                      )}`}
                    >
                      {formatSigned(chain.change1d)}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    共 {chain.stockCount} 檔跨台美股 · 漲 {chain.advancers} / 跌 {chain.decliners}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 選定產業鏈的上 → 中 → 下游三層圖譜 */}
          <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-amber-400" />
                  {activeChain.nameZh}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">{activeChain.subtitleZh}</p>
              </div>
              <div className="text-xs text-slate-400">
                點擊任一成分股看 K 線・點星號加入自選
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 relative">
              {activeChain.stages.map((stage, idx) => {
                const stageBadgeStyles = [
                  'bg-sky-500/15 text-sky-300 border-sky-500/40',
                  'bg-amber-500/15 text-amber-300 border-amber-500/40',
                  'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
                ][idx];
                const stageTag = idx === 0 ? '上游 UPSTREAM' : idx === 1 ? '中游 MIDSTREAM' : '下游 DOWNSTREAM';
                const stageStocks = stage.symbols
                  .map((sym) => data.stockMap[sym])
                  .filter((s): s is SectorStockRow => Boolean(s));

                return (
                  <div
                    key={stage.key}
                    className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-3 relative"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${stageBadgeStyles}`}
                      >
                        {stageTag}
                      </span>
                      <div className="text-right">
                        <div
                          className={`text-sm font-mono font-extrabold tabular-nums ${getMoveTextClass(
                            stage.change1d,
                            redUp
                          )}`}
                        >
                          {formatSigned(stage.change1d)}%
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          5日 {formatSigned(stage.change5d)}% · 漲 {stage.advancers}/跌{' '}
                          {stage.decliners}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-sm font-bold text-white">{stage.labelZh}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{stage.descriptionZh}</p>
                    </div>

                    {/* 成分股緊湊行情卡片 */}
                    <div className="space-y-1.5 flex-1">
                      {stageStocks.map((st) => {
                        const starred = watchlistSymbols.has(st.symbol);
                        return (
                          <div
                            key={st.symbol}
                            onClick={() => onSelectSymbol(st.symbol)}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800/80 hover:border-slate-700 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleWatchlist({
                                    symbol: st.symbol,
                                    market: st.market,
                                    nameZh: st.nameZh,
                                  });
                                }}
                                className={`shrink-0 ${
                                  starred
                                    ? 'text-amber-400'
                                    : 'text-slate-600 hover:text-amber-300'
                                }`}
                                title={starred ? '移出自選股' : '加入自選股'}
                              >
                                <Star className={`w-3.5 h-3.5 ${starred ? 'fill-amber-400' : ''}`} />
                              </button>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                                  st.market === 'TW'
                                    ? 'bg-sky-500/15 text-sky-300'
                                    : 'bg-purple-500/15 text-purple-300'
                                }`}
                              >
                                {st.market === 'TW' ? '台' : '美'}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-100 truncate">
                                  {st.nameZh}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5">
                                  <span>{st.code}</span>
                                  {st.nxActionZh && st.nxActionZh !== '—' && (
                                    <span className="text-amber-400/90 truncate max-w-[90px]">
                                      {st.nxActionZh}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-xs font-mono font-semibold text-white tabular-nums">
                                {formatRawNumber(st.price)}
                              </div>
                              <div
                                className={`text-[11px] font-mono font-bold tabular-nums ${getMoveTextClass(
                                  st.changePercent,
                                  redUp
                                )}`}
                              >
                                {formatSigned(st.changePercent)}%
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {idx < 2 && (
                      <div className="hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-slate-800 border border-slate-700 items-center justify-center text-amber-400 shadow">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= 子元件：成分股詳細清單表 =================
interface ConstituentTableProps {
  board: SectorBoardSummary;
  stocks: SectorStockRow[];
  timeframe: TimeframeKey;
  tfLabel: string;
  redUp: boolean;
  watchlistSymbols: Set<string>;
  stockSort: StockSortKey;
  stockSortAsc: boolean;
  onSort: (key: StockSortKey) => void;
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (item: { symbol: string; market: string; nameZh: string }) => void;
}

const ConstituentTable: React.FC<ConstituentTableProps> = ({
  board,
  stocks,
  timeframe,
  tfLabel,
  redUp,
  watchlistSymbols,
  stockSort,
  onSort,
  onSelectSymbol,
  onToggleWatchlist,
}) => {
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    setPage(1);
  }, [board.id]);

  const totalPages = Math.max(1, Math.ceil(stocks.length / pageSize));
  const pagedStocks = stocks.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="bg-slate-900/95 border border-slate-800 rounded-2xl overflow-hidden">
      {/* 板塊摘要頂欄 */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-950/60">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-extrabold text-white">{board.nameZh} — 成分股行情</h3>
            <span className="text-xs text-slate-400">({stocks.length} 檔)</span>
          </div>
          {board.descriptionZh && (
            <p className="text-[11px] text-slate-400 mt-0.5">{board.descriptionZh}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
          <span>
            當日：
            <strong className={getMoveTextClass(board.change1d, redUp)}>
              {formatSigned(board.change1d)}%
            </strong>
          </span>
          <span>
            5日：
            <strong className={getMoveTextClass(board.change5d, redUp)}>
              {formatSigned(board.change5d)}%
            </strong>
          </span>
          <span>
            20日：
            <strong className={getMoveTextClass(board.change20d, redUp)}>
              {formatSigned(board.change20d)}%
            </strong>
          </span>
          <span className="text-slate-400">
            成交額 {formatTurnoverUsdM(board.totalTurnoverUsdM)}
          </span>
        </div>
      </div>

      {/* 成分股資料表 */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="w-9 px-3 py-2.5 text-center">自選</th>
              <th className="text-left px-3 py-2.5 font-medium">名稱／代碼</th>
              <th className="text-right px-3 py-2.5 font-medium">最新價</th>
              <th
                onClick={() => onSort('changePercent')}
                className="text-right px-3 py-2.5 font-medium cursor-pointer hover:text-amber-300 select-none"
              >
                <span className="inline-flex items-center gap-1">
                  {tfLabel}漲跌
                  <ArrowUpDown className={`w-3 h-3 ${stockSort === 'changePercent' ? 'text-amber-400' : ''}`} />
                </span>
              </th>
              <th
                onClick={() => onSort('marketCapUsdB')}
                className="text-right px-3 py-2.5 font-medium cursor-pointer hover:text-amber-300 select-none hidden sm:table-cell"
              >
                <span className="inline-flex items-center gap-1">
                  市值 (USD)
                  <ArrowUpDown className={`w-3 h-3 ${stockSort === 'marketCapUsdB' ? 'text-amber-400' : ''}`} />
                </span>
              </th>
              <th
                onClick={() => onSort('pe')}
                className="text-right px-3 py-2.5 font-medium cursor-pointer hover:text-amber-300 select-none hidden md:table-cell"
              >
                P/E
              </th>
              <th
                onClick={() => onSort('fairValueUpsidePct')}
                className="text-right px-3 py-2.5 font-medium cursor-pointer hover:text-amber-300 select-none hidden lg:table-cell"
              >
                公允空間
              </th>
              <th className="text-center px-3 py-2.5 font-medium hidden xl:table-cell">NX 梯子</th>
              <th className="text-center px-3 py-2.5 font-medium">技術總評</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {pagedStocks.map((st) => {
              const starred = watchlistSymbols.has(st.symbol);
              const chg = getStockChange(st, timeframe);
              return (
                <tr
                  key={st.symbol}
                  onClick={() => onSelectSymbol(st.symbol)}
                  className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                >
                  <td className="px-3 py-2.5 text-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatchlist({
                          symbol: st.symbol,
                          market: st.market,
                          nameZh: st.nameZh,
                        });
                      }}
                      className={starred ? 'text-amber-400' : 'text-slate-600 hover:text-amber-300'}
                    >
                      <Star className={`w-3.5 h-3.5 ${starred ? 'fill-amber-400' : ''}`} />
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          st.market === 'TW'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-purple-500/15 text-purple-300'
                        }`}
                      >
                        {st.market === 'TW' ? '台' : '美'}
                      </span>
                      <div>
                        <div className="font-semibold text-white">{st.nameZh}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {st.code} · {st.industryZh}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                    {formatRawNumber(st.price)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${getMoveTextClass(
                      chg,
                      redUp
                    )}`}
                  >
                    {formatSigned(chg)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 hidden sm:table-cell">
                    {formatUsdB(st.marketCapUsdB)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 hidden md:table-cell">
                    {st.pe !== null ? st.pe.toFixed(1) : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums hidden lg:table-cell">
                    {st.fairValueUpsidePct !== null ? (
                      <span
                        className={
                          st.fairValueUpsidePct >= 8
                            ? 'text-emerald-400 font-semibold'
                            : st.fairValueUpsidePct <= -8
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }
                      >
                        {formatSigned(st.fairValueUpsidePct)}%
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center text-[11px] text-slate-300 hidden xl:table-cell">
                    {st.nxActionZh || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${getRatingBadgeClass(
                        st.technicalCode,
                        redUp
                      )}`}
                    >
                      {st.technicalLabelZh}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 分頁控制（針對大型產業如電子零組件 105 檔） */}
      {totalPages > 1 && (
        <div className="px-4 py-2.5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>
            顯示第 {(page - 1) * pageSize + 1} – {Math.min(page * pageSize, stocks.length)} 檔，共{' '}
            {stocks.length} 檔
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40"
            >
              上一頁
            </button>
            <span className="font-mono text-slate-300 px-1">
              {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40"
            >
              下一頁
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
