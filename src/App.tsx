import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ExternalLink,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Star,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  CalendarEvent,
  InstrumentOverview,
  MarketNote,
  PortfolioHolding,
  PriceAlert,
  WatchlistItem,
} from './types';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutAccount,
} from './lib/firebase';
import {
  formatRawNumber,
  formatSigned,
  formatTaipeiTime,
  formatVolume,
  getDisplayCode,
  getMoveBadgeClass,
  getMoveTextClass,
  getRatingBadgeClass,
} from './lib/format';
import { TickerTape } from './components/TickerTape';
import { Sparkline } from './components/Sparkline';
import { InstrumentDetailModal } from './components/InstrumentDetailModal';
import { PortfolioView } from './components/PortfolioView';
import { CalendarView } from './components/CalendarView';
import { AlertsView } from './components/AlertsView';

type MainTab = 'markets' | 'watchlist' | 'portfolio' | 'calendar' | 'alerts';
type MarketFilter = 'all' | 'index' | 'tw_stock' | 'tw_etf' | 'us_stock' | 'us_etf';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authBanner, setAuthBanner] = useState<{
    message: string;
    showExternalLink?: boolean;
  } | null>(null);

  const [instruments, setInstruments] = useState<InstrumentOverview[]>([]);
  const [usdTwdRate, setUsdTwdRate] = useState(32.45);
  const [marketUpdatedAt, setMarketUpdatedAt] = useState('');
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);

  // User synced collections
  const [watchlists, setWatchlists] = useState<WatchlistItem[]>([]);
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [notes, setNotes] = useState<MarketNote[]>([]);

  // UI state
  const [activeTab, setActiveTab] = useState<MainTab>('markets');
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all');
  const [redUp, setRedUp] = useState(true); // 台灣習慣：紅漲綠跌
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  // Search Omnibox
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    { symbol: string; market: string; nameZh: string; exchangeZh: string }[]
  >([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Load market overview + calendar
  const loadMarkets = async () => {
    setLoadingMarkets(true);
    try {
      const [mRes, cRes] = await Promise.all([
        fetch('/api/markets/overview'),
        fetch('/api/calendar'),
      ]);
      if (mRes.ok) {
        const data = await mRes.json();
        setInstruments(data.instruments || []);
        setUsdTwdRate(data.usdTwdRate || 32.45);
        setMarketUpdatedAt(data.updatedAt || '');
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        setCalendarEvents(cData.events || []);
      }
    } catch (err) {
      console.error('Failed to load markets:', err);
    } finally {
      setLoadingMarkets(false);
    }
  };

  useEffect(() => {
    loadMarkets();
    const interval = setInterval(loadMarkets, 90000);
    return () => clearInterval(interval);
  }, []);

  // Auth listener + scoped Firestore snapshots (never query before user resolves)
  useEffect(() => {
    let unsubs: Unsubscribe[] = [];
    const clearSubs = () => {
      unsubs.forEach((u) => u());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      clearSubs();
      setUser(currentUser);
      if (!currentUser) {
        setWatchlists([]);
        setHoldings([]);
        setAlerts([]);
        setNotes([]);
        return;
      }
      setAuthBanner(null);

      const uid = currentUser.uid;
      unsubs.push(
        onSnapshot(
          query(collection(db, 'watchlists'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<WatchlistItem, 'id'>) })
            );
            rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setWatchlists(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'watchlists')
        ),
        onSnapshot(
          query(collection(db, 'holdings'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<PortfolioHolding, 'id'>) })
            );
            rows.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
            setHoldings(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'holdings')
        ),
        onSnapshot(
          query(collection(db, 'alerts'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<PriceAlert, 'id'>) })
            );
            rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setAlerts(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'alerts')
        ),
        onSnapshot(
          query(collection(db, 'marketNotes'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<MarketNote, 'id'>) })
            );
            rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setNotes(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'marketNotes')
        )
      );
    });

    return () => {
      clearSubs();
      unsubAuth();
    };
  }, []);

  // Search debounce
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Deferred Sign-In Helper
  const ensureSignedIn = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogle();
    if (res.user) {
      setAuthBanner(null);
      return res.user;
    }
    if (res.errorMessage) {
      setAuthBanner({
        message: res.errorMessage,
        showExternalLink: res.needsExternalBrowser,
      });
    }
    return null;
  };

  // CRUD handlers
  const handleToggleWatchlist = async (item: {
    symbol: string;
    market: string;
    nameZh: string;
  }) => {
    const currentUser = await ensureSignedIn();
    if (!currentUser) return;

    const existing = watchlists.find((w) => w.symbol === item.symbol);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'watchlists', existing.id));
      } else {
        await addDoc(collection(db, 'watchlists'), {
          ownerId: currentUser.uid,
          symbol: item.symbol,
          market: item.market,
          nameZh: item.nameZh.slice(0, 80),
          note: '',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'watchlists');
    }
  };

  const handleAddHolding = async (payload: {
    symbol: string;
    market: string;
    nameZh: string;
    shares: number;
    avgCost: number;
    currency: 'TWD' | 'USD';
    note: string;
  }) => {
    const currentUser = await ensureSignedIn();
    if (!currentUser) return;
    try {
      await addDoc(collection(db, 'holdings'), {
        ownerId: currentUser.uid,
        symbol: payload.symbol,
        market: payload.market,
        nameZh: payload.nameZh.slice(0, 80),
        shares: payload.shares,
        avgCost: payload.avgCost,
        currency: payload.currency,
        note: payload.note.slice(0, 300),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'holdings');
    }
  };

  const handleDeleteHolding = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'holdings', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `holdings/${id}`);
    }
  };

  const handleCreateAlert = async (payload: {
    symbol: string;
    market: string;
    nameZh: string;
    condition: 'above' | 'below';
    targetPrice: number;
    note: string;
  }) => {
    const currentUser = await ensureSignedIn();
    if (!currentUser) return;
    try {
      await addDoc(collection(db, 'alerts'), {
        ownerId: currentUser.uid,
        symbol: payload.symbol,
        market: payload.market,
        nameZh: payload.nameZh.slice(0, 80),
        condition: payload.condition,
        targetPrice: payload.targetPrice,
        note: payload.note.slice(0, 200),
        active: true,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'alerts');
    }
  };

  const handleToggleAlert = async (alertItem: PriceAlert) => {
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'alerts', alertItem.id), {
        active: !alertItem.active,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `alerts/${alertItem.id}`);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'alerts', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `alerts/${id}`);
    }
  };

  const handleCreateNote = async (payload: {
    symbol: string;
    title: string;
    content: string;
    sentiment: 'bullish' | 'neutral' | 'bearish';
    eventDate: string;
  }) => {
    const currentUser = await ensureSignedIn();
    if (!currentUser) return;
    try {
      await addDoc(collection(db, 'marketNotes'), {
        ownerId: currentUser.uid,
        symbol: payload.symbol.slice(0, 32),
        title: payload.title.slice(0, 120),
        content: payload.content.slice(0, 2000),
        sentiment: payload.sentiment,
        eventDate: payload.eventDate.slice(0, 20),
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'marketNotes');
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'marketNotes', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `marketNotes/${id}`);
    }
  };

  const watchedSet = useMemo(() => new Set(watchlists.map((w) => w.symbol)), [watchlists]);
  const bySymbol = useMemo(
    () => new Map(instruments.map((i) => [i.symbol, i])),
    [instruments]
  );

  const filteredInstruments = useMemo(() => {
    if (marketFilter === 'all') return instruments;
    return instruments.filter((i) => i.category === marketFilter);
  }, [instruments, marketFilter]);

  const topMovers = useMemo(() => {
    const stocks = instruments.filter((i) => i.category !== 'index' && i.category !== 'fx');
    const gainers = [...stocks]
      .sort((a, b) => b.quote.changePercent - a.quote.changePercent)
      .slice(0, 4);
    const losers = [...stocks]
      .sort((a, b) => a.quote.changePercent - b.quote.changePercent)
      .slice(0, 4);
    return { gainers, losers };
  }, [instruments]);

  const triggeredAlertsCount = useMemo(() => {
    return alerts.filter((a) => {
      if (!a.active) return false;
      const cur = bySymbol.get(a.symbol)?.quote.price;
      if (cur === undefined) return false;
      return (
        (a.condition === 'above' && cur >= a.targetPrice) ||
        (a.condition === 'below' && cur <= a.targetPrice)
      );
    }).length;
  }, [alerts, bySymbol]);

  const keyIndices = useMemo(
    () => instruments.filter((i) => i.category === 'index' || i.category === 'fx'),
    [instruments]
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Ticker Tape */}
      <TickerTape
        instruments={instruments}
        redUp={redUp}
        onSelect={(sym) => setSelectedSymbol(sym)}
      />

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shadow-amber-500/20">
              台
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight">
                台美股投資視界
              </h1>
              <p className="text-[11px] text-slate-400">私人金融行情・技術摘要・投資組合</p>
            </div>
          </div>

          {/* Omnibox Search */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <div className="flex items-center bg-slate-900 border border-slate-700/80 focus-within:border-amber-400 rounded-xl px-3 py-1.5">
              <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="搜尋台美股代碼或名稱（如 2330、台積電、NVDA、0050）"
                className="w-full bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-40 max-h-80 overflow-y-auto">
                {searchResults.map((r) => (
                  <button
                    key={r.symbol}
                    onMouseDown={() => {
                      setSelectedSymbol(r.symbol);
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-slate-800 flex items-center justify-between text-xs border-b border-slate-800/60 last:border-0"
                  >
                    <div>
                      <span className="font-semibold text-white">{r.nameZh}</span>
                      <span className="ml-2 font-mono text-amber-300">
                        {getDisplayCode(r.symbol)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">{r.exchangeZh}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRedUp((v) => !v)}
              title="切換漲跌顏色慣例"
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {redUp ? '紅漲綠跌 (台)' : '綠漲紅跌 (美)'}
            </button>

            <button
              onClick={loadMarkets}
              disabled={loadingMarkets}
              title="重新整理行情"
              className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingMarkets ? 'animate-spin' : ''}`} />
            </button>

            {user ? (
              <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-xl pl-2.5 pr-1.5 py-1">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || '會員頭像'}
                    className="w-6 h-6 rounded-full"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center">
                    {(user.displayName || user.email || 'U')[0]}
                  </div>
                )}
                <span className="text-xs text-slate-200 hidden md:inline max-w-[110px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  onClick={() => signOutAccount()}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800"
                  title="登出帳號"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => ensureSignedIn()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Google 登入
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="border-t border-slate-800/80 bg-slate-900/50">
          <div className="max-w-[1440px] mx-auto px-4 flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'markets', label: '市場行情總覽', icon: TrendingUp },
              { id: 'watchlist', label: `我的自選股 (${watchlists.length})`, icon: Star },
              { id: 'portfolio', label: `投資組合 (${holdings.length})`, icon: Wallet },
              { id: 'calendar', label: '財經與財報日曆', icon: CalendarDays },
              {
                id: 'alerts',
                label: `價格警示 (${alerts.length})`,
                icon: Bell,
                badge: triggeredAlertsCount,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as MainTab)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? 'border-amber-400 text-amber-300'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge ? (
                    <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-rose-500 text-white font-bold">
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
            <span className="ml-auto text-[11px] text-slate-500 hidden lg:inline whitespace-nowrap">
              最後更新：{formatTaipeiTime(marketUpdatedAt)}（台北時間）
            </span>
          </div>
        </div>
      </header>

      {/* Auth Notice Banner (including iframe / popup fallback link) */}
      {authBanner && (
        <div className="max-w-[1440px] w-full mx-auto px-4 pt-4">
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3"
          >
            <span>{authBanner.message}</span>
            {authBanner.showExternalLink && (
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                於獨立瀏覽器開啟以登入
              </a>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-[1440px] w-full mx-auto px-4 py-5 flex-1">
        {activeTab === 'markets' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 8 cols: Index Cards + Market Table */}
            <div className="lg:col-span-8 space-y-5">
              {/* Key Index Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {keyIndices.map((idx) => (
                  <button
                    key={idx.symbol}
                    onClick={() => setSelectedSymbol(idx.symbol)}
                    className="bg-slate-900/90 hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 rounded-xl p-3.5 text-left transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-300 truncate">
                        {idx.nameZh}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {getDisplayCode(idx.symbol)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-lg font-bold font-mono tabular-nums text-white">
                          {formatRawNumber(idx.quote.price)}
                        </div>
                        <div
                          className={`text-xs font-mono tabular-nums font-semibold flex items-center gap-0.5 ${getMoveTextClass(
                            idx.quote.change,
                            redUp
                          )}`}
                        >
                          {idx.quote.change >= 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {formatSigned(idx.quote.changePercent)}%
                        </div>
                      </div>
                      <Sparkline
                        values={idx.sparkline}
                        positive={idx.quote.change >= 0}
                        redUp={redUp}
                        width={66}
                        height={26}
                      />
                    </div>
                  </button>
                ))}
              </div>

              {/* Main Markets Table */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {[
                      { id: 'all', label: '全部標的' },
                      { id: 'tw_stock', label: '台股權值' },
                      { id: 'tw_etf', label: '台股 ETF' },
                      { id: 'us_stock', label: '美股焦點' },
                      { id: 'us_etf', label: '美股 ETF' },
                      { id: 'index', label: '大盤指數' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setMarketFilter(f.id as MarketFilter)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                          marketFilter === f.id
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    點擊任意列開啟互動 K 線圖與完整技術摘要
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="w-9 px-3 py-2.5 text-center">自選</th>
                        <th className="text-left px-3 py-2.5 font-medium">名稱／代碼</th>
                        <th className="text-right px-3 py-2.5 font-medium">最新價</th>
                        <th className="text-right px-3 py-2.5 font-medium">漲跌／幅度</th>
                        <th className="text-center px-3 py-2.5 font-medium hidden sm:table-cell">
                          近月走勢
                        </th>
                        <th className="text-center px-3 py-2.5 font-medium">技術總評</th>
                        <th className="text-right px-4 py-2.5 font-medium hidden md:table-cell">
                          成交量
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {loadingMarkets && instruments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-14 text-center text-slate-400">
                            正在同步台美股行情與技術指標…
                          </td>
                        </tr>
                      ) : (
                        filteredInstruments.map((item) => {
                          const watched = watchedSet.has(item.symbol);
                          return (
                            <tr
                              key={item.symbol}
                              onClick={() => setSelectedSymbol(item.symbol)}
                              className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                            >
                              <td
                                className="px-3 py-2.5 text-center"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleWatchlist({
                                    symbol: item.symbol,
                                    market: item.market,
                                    nameZh: item.nameZh,
                                  });
                                }}
                              >
                                <button
                                  aria-label="切換自選股"
                                  className="p-1 rounded hover:bg-slate-700"
                                >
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
                                <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] rounded font-semibold ${
                                      item.market === 'TW'
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : item.market === 'US'
                                          ? 'bg-sky-500/15 text-sky-300'
                                          : 'bg-purple-500/15 text-purple-300'
                                    }`}
                                  >
                                    {item.market === 'TW'
                                      ? '台'
                                      : item.market === 'US'
                                        ? '美'
                                        : '匯'}
                                  </span>
                                  <span>{item.nameZh}</span>
                                </div>
                                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                                  {getDisplayCode(item.symbol)} · {item.sectorZh}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                                {formatRawNumber(item.quote.price)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border font-semibold ${getMoveBadgeClass(
                                    item.quote.change,
                                    redUp
                                  )}`}
                                >
                                  {formatSigned(item.quote.changePercent)}%
                                </span>
                                <div
                                  className={`text-[11px] mt-0.5 ${getMoveTextClass(
                                    item.quote.change,
                                    redUp
                                  )}`}
                                >
                                  {formatSigned(item.quote.change)}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 hidden sm:table-cell">
                                <div className="flex justify-center">
                                  <Sparkline
                                    values={item.sparkline}
                                    positive={item.quote.change >= 0}
                                    redUp={redUp}
                                  />
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${getRatingBadgeClass(
                                    item.technicalRating.code,
                                    redUp
                                  )}`}
                                >
                                  {item.technicalRating.labelZh}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400 hidden md:table-cell">
                                {formatVolume(item.quote.volume)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right 4 cols: Watchlist Quick Panel + Movers + Upcoming Events */}
            <div className="lg:col-span-4 space-y-5">
              {/* Sidebar Watchlist */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    我的自選股速覽
                  </h3>
                  <button
                    onClick={() => setActiveTab('watchlist')}
                    className="text-xs text-amber-400 hover:text-amber-300"
                  >
                    管理全部
                  </button>
                </div>
                {watchlists.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400 space-y-2">
                    <p>
                      {user
                        ? '尚未加入自選股，點擊左側行情表的星號即可追蹤。'
                        : '點擊任意標的星號，或登入 Google 帳號同步您的跨裝置自選股。'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/70">
                    {watchlists.slice(0, 8).map((w) => {
                      const live = bySymbol.get(w.symbol);
                      return (
                        <button
                          key={w.id}
                          onClick={() => setSelectedSymbol(w.symbol)}
                          className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-800/50 text-left text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-100">{w.nameZh}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {getDisplayCode(w.symbol)}
                            </div>
                          </div>
                          {live ? (
                            <div className="text-right font-mono tabular-nums">
                              <div className="text-white font-semibold">
                                {formatRawNumber(live.quote.price)}
                              </div>
                              <div className={getMoveTextClass(live.quote.change, redUp)}>
                                {formatSigned(live.quote.changePercent)}%
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">點擊查看</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top Gainers / Losers */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-amber-400" />
                  台美焦點強弱勢排行
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">強勢領漲</div>
                    {topMovers.gainers.map((item) => (
                      <button
                        key={item.symbol}
                        onClick={() => setSelectedSymbol(item.symbol)}
                        className="w-full p-2 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800/80 flex items-center justify-between"
                      >
                        <span className="truncate text-slate-200 font-medium">{item.nameZh}</span>
                        <span
                          className={`font-mono tabular-nums font-semibold ml-1 ${getMoveTextClass(
                            item.quote.change,
                            redUp
                          )}`}
                        >
                          {formatSigned(item.quote.changePercent)}%
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">弱勢回檔</div>
                    {topMovers.losers.map((item) => (
                      <button
                        key={item.symbol}
                        onClick={() => setSelectedSymbol(item.symbol)}
                        className="w-full p-2 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800/80 flex items-center justify-between"
                      >
                        <span className="truncate text-slate-200 font-medium">{item.nameZh}</span>
                        <span
                          className={`font-mono tabular-nums font-semibold ml-1 ${getMoveTextClass(
                            item.quote.change,
                            redUp
                          )}`}
                        >
                          {formatSigned(item.quote.changePercent)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Upcoming High-Importance Macro & Earnings */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-sky-400" />
                    近期三星重點財經事件
                  </h3>
                  <button
                    onClick={() => setActiveTab('calendar')}
                    className="text-xs text-amber-400 hover:text-amber-300"
                  >
                    完整日曆
                  </button>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {calendarEvents
                    .filter((e) => e.importance === 3)
                    .slice(0, 4)
                    .map((ev) => (
                      <div key={ev.id} className="px-4 py-2.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-mono">
                            {ev.date} {ev.timeTaipei}
                          </span>
                          <span className="text-amber-300">{ev.countryZh}</span>
                        </div>
                        <div className="font-medium text-slate-100 mt-0.5">{ev.titleZh}</div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'watchlist' && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  我的台美股自選清單 ({watchlists.length})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  支援在頂部搜尋列輸入任何台股四碼代碼（如 2357）或美股代碼（如 PLTR）加入追蹤
                </p>
              </div>
            </div>
            {watchlists.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">
                {user
                  ? '您的自選股清單目前為空，請回到「市場行情總覽」或透過搜尋列點選星號加入標的。'
                  : '登入 Google 帳號即可跨裝置保存您的個人台美股自選股清單。'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-medium">標的</th>
                      <th className="text-right px-3 py-2.5 font-medium">最新價</th>
                      <th className="text-right px-3 py-2.5 font-medium">漲跌幅</th>
                      <th className="text-center px-3 py-2.5 font-medium">技術總評</th>
                      <th className="text-right px-4 py-2.5 font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {watchlists.map((w) => {
                      const live = bySymbol.get(w.symbol);
                      return (
                        <tr
                          key={w.id}
                          onClick={() => setSelectedSymbol(w.symbol)}
                          className="hover:bg-slate-800/40 cursor-pointer"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-white">{w.nameZh}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {w.symbol}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-white font-semibold">
                            {live ? formatRawNumber(live.quote.price) : '點擊載入'}
                          </td>
                          <td
                            className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${
                              live ? getMoveTextClass(live.quote.change, redUp) : 'text-slate-500'
                            }`}
                          >
                            {live ? `${formatSigned(live.quote.changePercent)}%` : '—'}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {live ? (
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${getRatingBadgeClass(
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
                              handleToggleWatchlist(w);
                            }}
                          >
                            <button className="px-2.5 py-1 rounded-lg border border-slate-700 text-slate-300 hover:text-rose-300 hover:border-rose-500/40">
                              移除自選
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
        )}

        {activeTab === 'portfolio' && (
          <PortfolioView
            holdings={holdings}
            instruments={instruments}
            usdTwdRate={usdTwdRate}
            redUp={redUp}
            isSignedIn={Boolean(user)}
            onSelectInstrument={(sym) => setSelectedSymbol(sym)}
            onAddHolding={handleAddHolding}
            onDeleteHolding={handleDeleteHolding}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            events={calendarEvents}
            notes={notes}
            isSignedIn={Boolean(user)}
            onSelectInstrument={(sym) => setSelectedSymbol(sym)}
            onCreateNote={handleCreateNote}
            onDeleteNote={handleDeleteNote}
          />
        )}

        {activeTab === 'alerts' && (
          <AlertsView
            alerts={alerts}
            instruments={instruments}
            isSignedIn={Boolean(user)}
            onSelectInstrument={(sym) => setSelectedSymbol(sym)}
            onCreateAlert={handleCreateAlert}
            onToggleAlert={handleToggleAlert}
            onDeleteAlert={handleDeleteAlert}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-4 text-center text-[11px] text-slate-500">
        台美股投資視界・私人金融行情與技術分析工作站｜行情資訊僅供個人投資研究參考，不構成任何投資建議
      </footer>

      {/* Instrument Detail Modal */}
      {selectedSymbol && (
        <InstrumentDetailModal
          symbol={selectedSymbol}
          redUp={redUp}
          isWatched={watchedSet.has(selectedSymbol)}
          onClose={() => setSelectedSymbol(null)}
          onToggleWatchlist={handleToggleWatchlist}
          onCreateAlert={handleCreateAlert}
          onCreateNote={handleCreateNote}
          onDeleteNote={handleDeleteNote}
          notes={notes}
          alerts={alerts}
        />
      )}
    </div>
  );
}
