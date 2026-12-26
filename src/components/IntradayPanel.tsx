import React, { useEffect, useRef, useState } from 'react';
import { Activity, Clock, Gauge, Layers, Radio, RefreshCw, Zap } from 'lucide-react';
import type { IntradayInfo, IntradayTick, OrderBookLevel } from '../types';
import { formatRawNumber, formatSigned, formatVolume, getMoveTextClass } from '../lib/format';
import {
  loadStreamKeyPrefs,
  STREAM_KEYS_UPDATED_EVENT,
  type StreamKeyPrefs,
} from '../lib/streamKeys';
import { StreamSettingsModal } from './StreamSettingsModal';

interface IntradayPanelProps {
  symbol: string;
  market: string;
  redUp: boolean;
  autoRefresh: boolean;
  layout?: 'sidebar' | 'wide';
  onLiveQuoteTick?: (info: IntradayInfo) => void;
}

type WsState = 'off' | 'connecting' | 'live' | 'fallback';

function formatClockFromMs(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return '--:--:--';
  }
}

export const IntradayPanel: React.FC<IntradayPanelProps> = ({
  symbol,
  market,
  redUp,
  autoRefresh,
  layout = 'wide',
  onLiveQuoteTick,
}) => {
  const [info, setInfo] = useState<IntradayInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paneMode, setPaneMode] = useState<'both' | 'book' | 'ticks'>('both');
  const [priceFlash, setPriceFlash] = useState<'up' | 'down' | null>(null);
  const [changedLevels, setChangedLevels] = useState<Record<string, 'up' | 'down'>>({});

  // BYOK 毫秒串流金鑰與 WebSocket 狀態
  const [streamPrefs, setStreamPrefs] = useState<StreamKeyPrefs>(() => loadStreamKeyPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wsState, setWsState] = useState<WsState>('off');
  const [wsProviderLabel, setWsProviderLabel] = useState<string>('');
  const [wsHintZh, setWsHintZh] = useState<string>('');

  const prevPriceRef = useRef<number | null>(null);
  const prevBookRef = useRef<Record<string, number>>({});
  const lastFugleSerialRef = useRef<number>(0);
  const onLiveQuoteTickRef = useRef(onLiveQuoteTick);
  onLiveQuoteTickRef.current = onLiveQuoteTick;

  // 監聽本機金鑰變更事件（設定視窗儲存後立即生效）
  useEffect(() => {
    const handler = () => setStreamPrefs(loadStreamKeyPrefs());
    window.addEventListener(STREAM_KEYS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(STREAM_KEYS_UPDATED_EVENT, handler);
  }, []);

  const triggerPriceFlash = (nextPrice: number | null) => {
    if (nextPrice === null || !Number.isFinite(nextPrice)) return;
    if (prevPriceRef.current !== null && nextPrice !== prevPriceRef.current) {
      setPriceFlash(nextPrice > prevPriceRef.current ? 'up' : 'down');
      window.setTimeout(() => setPriceFlash(null), 550);
    }
    prevPriceRef.current = nextPrice;
  };

  const diffOrderBookLevels = (bids: OrderBookLevel[], asks: OrderBookLevel[]) => {
    const nextMap: Record<string, number> = {};
    const diffMap: Record<string, 'up' | 'down'> = {};
    bids.forEach((lv, i) => {
      const k = `b-${i}-${lv.price}`;
      nextMap[k] = lv.volumeLots;
      if (prevBookRef.current[k] !== undefined && prevBookRef.current[k] !== lv.volumeLots) {
        diffMap[`b-${i}`] = lv.volumeLots > prevBookRef.current[k] ? 'up' : 'down';
      }
    });
    asks.forEach((lv, i) => {
      const k = `a-${i}-${lv.price}`;
      nextMap[k] = lv.volumeLots;
      if (prevBookRef.current[k] !== undefined && prevBookRef.current[k] !== lv.volumeLots) {
        diffMap[`a-${i}`] = lv.volumeLots > prevBookRef.current[k] ? 'up' : 'down';
      }
    });
    prevBookRef.current = nextMap;
    if (Object.keys(diffMap).length > 0) {
      setChangedLevels(diffMap);
      window.setTimeout(() => setChangedLevels({}), 550);
    }
  };

  const fetchIntraday = async (silent = false, mergeOnlyMeta = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch(`/api/intraday/${encodeURIComponent(symbol)}`);
      if (!res.ok) return;
      const json = await res.json();
      const next: IntradayInfo | undefined = json?.intraday;
      if (!next) return;

      if (mergeOnlyMeta) {
        // WebSocket 串流運作中時，REST 僅更新 VWAP、漲跌停、美股買賣一檔等輔助欄位，不覆蓋毫秒五檔與逐筆
        setInfo((prev) => {
          if (!prev || prev.symbol !== next.symbol) return next;
          return {
            ...prev,
            sessionState: next.sessionState,
            sessionLabelZh: next.sessionLabelZh,
            vwap: next.vwap ?? prev.vwap,
            limitUp: next.limitUp ?? prev.limitUp,
            limitDown: next.limitDown ?? prev.limitDown,
            level1Quote: next.level1Quote ?? prev.level1Quote,
            open: next.open ?? prev.open,
            high: Math.max(prev.high ?? 0, next.high ?? 0) || next.high,
            low:
              prev.low && next.low
                ? Math.min(prev.low, next.low)
                : next.low ?? prev.low,
          };
        });
      } else {
        const liveP = next.extendedPrice ?? next.price ?? null;
        triggerPriceFlash(liveP);
        if (next.orderBook) {
          diffOrderBookLevels(next.orderBook.bids, next.orderBook.asks);
        }
        setInfo(next);
        onLiveQuoteTickRef.current?.(next);
      }
    } catch {
      // 忽略單次背景輪詢失敗，下個週期自動重試
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setInfo(null);
    prevPriceRef.current = null;
    prevBookRef.current = {};
    lastFugleSerialRef.current = 0;
    setPriceFlash(null);
    setChangedLevels({});
    fetchIntraday(false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const isLiveSession =
    info?.sessionState === 'OPEN' ||
    info?.sessionState === 'PRE_MARKET' ||
    info?.sessionState === 'POST_MARKET';

  // ===== 毫秒級 WebSocket 直連引擎（富果 Fugle v1.0 / Finnhub）=====
  useEffect(() => {
    if (!autoRefresh || !streamPrefs.enabled) {
      setWsState('off');
      setWsProviderLabel('');
      setWsHintZh('');
      return;
    }

    // 1. 台股（上市／上櫃）：富果 Fugle MarketData v1.0 WebSocket（五檔 books + 逐筆 trades）
    if (market === 'TW' && streamPrefs.fugleApiKey) {
      const code = symbol.replace(/^TW:/, '').trim();
      if (!/^\d{4,6}[A-Z]?$/i.test(code)) {
        setWsState('off');
        return;
      }

      let closedByCleanup = false;
      let pingTimer: number | null = null;
      let ws: WebSocket | null = null;

      setWsState('connecting');
      setWsProviderLabel('Fugle 連線中');
      setWsHintZh('');

      try {
        ws = new WebSocket('wss://api.fugle.tw/marketdata/v1.0/stock/streaming');
      } catch {
        setWsState('fallback');
        setWsHintZh('瀏覽器無法建立 WebSocket，已切回 3 秒免費盤口');
        return;
      }

      ws.onopen = () => {
        if (closedByCleanup || !ws) return;
        ws.send(JSON.stringify({ event: 'auth', data: { apikey: streamPrefs.fugleApiKey } }));
      };

      ws.onmessage = (evt) => {
        if (closedByCleanup) return;
        try {
          const msg = JSON.parse(String(evt.data || '{}'));
          if (msg.event === 'authenticated') {
            setWsState('live');
            setWsProviderLabel('Fugle 毫秒');
            setWsHintZh('富果毫秒級五檔＋逐筆串流中');
            ws?.send(JSON.stringify({ event: 'subscribe', data: { channel: 'books', symbol: code } }));
            ws?.send(JSON.stringify({ event: 'subscribe', data: { channel: 'trades', symbol: code } }));
            pingTimer = window.setInterval(() => {
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ event: 'ping' }));
              }
            }, 25000);
            return;
          }

          if (msg.event === 'error') {
            const c = Number(msg.code);
            setWsState('fallback');
            setWsProviderLabel('Fugle 備援');
            setWsHintZh(
              c === 1000
                ? '富果 API Key 無效，已自動切回 3 秒免費盤口'
                : c === 1003
                  ? '已達免費 1 條連線上限（可能另有分頁開啟），已切回 3 秒備援'
                  : `富果串流訊息（${msg.data?.message || c}），已切回 3 秒備援`
            );
            return;
          }

          if ((msg.event === 'data' || msg.event === 'snapshot') && msg.data) {
            const d = msg.data;

            // 即時五檔委買委賣 (books)
            if (msg.channel === 'books' && (Array.isArray(d.bids) || Array.isArray(d.asks))) {
              const bids: OrderBookLevel[] = (d.bids || [])
                .filter((x: any) => Number(x?.price) > 0)
                .slice(0, 5)
                .map((x: any) => ({
                  price: Number(x.price),
                  volumeLots: Math.round(Number(x.size ?? 0)),
                }));
              const asks: OrderBookLevel[] = (d.asks || [])
                .filter((x: any) => Number(x?.price) > 0)
                .slice(0, 5)
                .map((x: any) => ({
                  price: Number(x.price),
                  volumeLots: Math.round(Number(x.size ?? 0)),
                }));

              const totalBidLots = bids.reduce((a, b) => a + b.volumeLots, 0);
              const totalAskLots = asks.reduce((a, b) => a + b.volumeLots, 0);
              const sum = totalBidLots + totalAskLots;
              const bidRatioPct = sum > 0 ? Number(((totalBidLots / sum) * 100).toFixed(1)) : 50;

              diffOrderBookLevels(bids, asks);

              setInfo((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  sourceZh: '富果 Fugle 毫秒五檔',
                  localTime: d.time ? formatClockFromMs(Math.floor(d.time / 1000), 'Asia/Taipei') : prev.localTime,
                  buyPressurePct: bidRatioPct,
                  orderBook: {
                    bids,
                    asks,
                    totalBidLots,
                    totalAskLots,
                    bidRatioPct,
                  },
                  updatedAt: new Date().toISOString(),
                };
              });
            }

            // 即時逐筆成交 (trades)
            if (msg.channel === 'trades' && Number(d.price) > 0) {
              const serial = Number(d.serial ?? 0);
              if (serial > 0 && serial === lastFugleSerialRef.current) return;
              if (serial > 0) lastFugleSerialRef.current = serial;

              const tradePrice = Number(d.price);
              const sizeLots = Math.round(Number(d.size ?? 0));
              const totalVolLots = Math.round(Number(d.volume ?? 0));
              const bid = Number(d.bid ?? 0);
              const ask = Number(d.ask ?? 0);
              const side: 'buy' | 'sell' | 'neutral' =
                ask > 0 && tradePrice >= ask
                  ? 'buy'
                  : bid > 0 && tradePrice <= bid
                    ? 'sell'
                    : prevPriceRef.current !== null
                      ? tradePrice > prevPriceRef.current
                        ? 'buy'
                        : tradePrice < prevPriceRef.current
                          ? 'sell'
                          : 'neutral'
                      : 'neutral';

              const timeStr = d.time
                ? formatClockFromMs(Math.floor(d.time / 1000), 'Asia/Taipei')
                : '--:--:--';

              triggerPriceFlash(tradePrice);

              const newTick: IntradayTick = {
                time: timeStr,
                price: tradePrice,
                volume: sizeLots,
                unitZh: '張',
                side,
                sessionZh: d.isTrial ? '試撮' : '毫秒',
              };

              setInfo((prev) => {
                if (!prev) return prev;
                const refPrev = prev.prevClose && prev.prevClose > 0 ? prev.prevClose : tradePrice;
                const change = Number((tradePrice - refPrev).toFixed(2));
                const changePercent =
                  refPrev > 0 ? Number(((change / refPrev) * 100).toFixed(2)) : 0;

                const nextTicks = [newTick, ...(prev.recentTicks || [])].slice(0, 35);
                const updated: IntradayInfo = {
                  ...prev,
                  price: tradePrice,
                  change,
                  changePercent,
                  high: prev.high ? Math.max(prev.high, tradePrice) : tradePrice,
                  low: prev.low ? Math.min(prev.low, tradePrice) : tradePrice,
                  totalLots: totalVolLots > 0 ? totalVolLots : prev.totalLots,
                  volumeShares: totalVolLots > 0 ? totalVolLots * 1000 : prev.volumeShares,
                  localTime: timeStr,
                  ticksSourceZh: '富果 Fugle 毫秒逐筆',
                  recentTicks: nextTicks,
                  updatedAt: new Date().toISOString(),
                };
                onLiveQuoteTickRef.current?.(updated);
                return updated;
              });
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (closedByCleanup) return;
        setWsState('fallback');
        setWsProviderLabel('3s 備援');
        setWsHintZh('富果連線異常，已自動切換 3 秒免費盤口');
      };

      ws.onclose = (ev) => {
        if (pingTimer !== null) window.clearInterval(pingTimer);
        if (closedByCleanup) return;
        setWsState('fallback');
        setWsProviderLabel('3s 備援');
        setWsHintZh(
          ev.code === 1013
            ? '免費方案同時限 1 條連線，已自動切換 3 秒備援'
            : '富果連線已中斷，已自動切換 3 秒免費盤口'
        );
      };

      return () => {
        closedByCleanup = true;
        if (pingTimer !== null) window.clearInterval(pingTimer);
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };
    }

    // 2. 美股：Finnhub WebSocket（毫秒逐筆成交 trade）
    if (market === 'US' && streamPrefs.finnhubApiKey) {
      const usTicker = symbol.replace(/^US:/, '').trim().toUpperCase();
      if (!/^[A-Z0-9.-]{1,10}$/.test(usTicker)) {
        setWsState('off');
        return;
      }

      let closedByCleanup = false;
      let ws: WebSocket | null = null;

      setWsState('connecting');
      setWsProviderLabel('Finnhub 連線中');
      setWsHintZh('');

      try {
        ws = new WebSocket(
          `wss://ws.finnhub.io?token=${encodeURIComponent(streamPrefs.finnhubApiKey)}`
        );
      } catch {
        setWsState('fallback');
        setWsHintZh('瀏覽器無法建立 WebSocket，已切回 3 秒免費盤口');
        return;
      }

      ws.onopen = () => {
        if (closedByCleanup || !ws) return;
        setWsState('live');
        setWsProviderLabel('Finnhub 毫秒');
        setWsHintZh('Finnhub 美股毫秒逐筆成交流連線中');
        ws.send(JSON.stringify({ type: 'subscribe', symbol: usTicker }));
      };

      ws.onmessage = (evt) => {
        if (closedByCleanup) return;
        try {
          const msg = JSON.parse(String(evt.data || '{}'));
          if (msg.type === 'trade' && Array.isArray(msg.data) && msg.data.length > 0) {
            const batch = msg.data.slice(-8);
            const newest = batch[batch.length - 1];
            const latestPrice = Number(newest.p);
            if (!Number.isFinite(latestPrice) || latestPrice <= 0) return;

            triggerPriceFlash(latestPrice);

            setInfo((prev) => {
              if (!prev) return prev;
              const bid = prev.level1Quote?.bidPrice ?? 0;
              const ask = prev.level1Quote?.askPrice ?? 0;
              let cursorPrice = prev.price ?? latestPrice;

              const incomingTicks: IntradayTick[] = batch
                .map((tr: any) => {
                  const p = Number(tr.p);
                  const v = Math.round(Number(tr.v ?? 0));
                  const tMs = Number(tr.t ?? Date.now());
                  const side: 'buy' | 'sell' | 'neutral' =
                    ask > 0 && p >= ask
                      ? 'buy'
                      : bid > 0 && p <= bid
                        ? 'sell'
                        : p > cursorPrice
                          ? 'buy'
                          : p < cursorPrice
                            ? 'sell'
                            : 'neutral';
                  cursorPrice = p;
                  return {
                    time: formatClockFromMs(tMs, 'America/New_York'),
                    price: Number(p.toFixed(2)),
                    volume: v,
                    unitZh: '股',
                    side,
                    sessionZh: '毫秒',
                  };
                })
                .reverse();

              const refPrev = prev.prevClose && prev.prevClose > 0 ? prev.prevClose : latestPrice;
              const change = Number((latestPrice - refPrev).toFixed(2));
              const changePercent =
                refPrev > 0 ? Number(((change / refPrev) * 100).toFixed(2)) : 0;

              const isExtended =
                prev.sessionState === 'PRE_MARKET' || prev.sessionState === 'POST_MARKET';

              const updated: IntradayInfo = {
                ...prev,
                price: isExtended ? prev.price : Number(latestPrice.toFixed(2)),
                change: isExtended ? prev.change : change,
                changePercent: isExtended ? prev.changePercent : changePercent,
                extendedPrice: isExtended ? Number(latestPrice.toFixed(2)) : prev.extendedPrice,
                extendedChange: isExtended ? change : prev.extendedChange,
                extendedChangePercent: isExtended ? changePercent : prev.extendedChangePercent,
                localTime: incomingTicks[0]?.time || prev.localTime,
                ticksSourceZh: 'Finnhub 毫秒逐筆',
                recentTicks: [...incomingTicks, ...(prev.recentTicks || [])].slice(0, 35),
                updatedAt: new Date().toISOString(),
              };
              onLiveQuoteTickRef.current?.(updated);
              return updated;
            });
          }
        } catch {
          // ignore non-json frames
        }
      };

      ws.onerror = () => {
        if (closedByCleanup) return;
        setWsState('fallback');
        setWsProviderLabel('3s 備援');
        setWsHintZh('Finnhub 連線異常，已自動切回 3 秒免費盤口');
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setWsState('fallback');
        setWsProviderLabel('3s 備援');
        setWsHintZh('Finnhub 連線中斷（請確認 Key 有效或無其他分頁搶線），已切回 3 秒備援');
      };

      return () => {
        closedByCleanup = true;
        try {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'unsubscribe', symbol: usTicker }));
          }
          ws?.close();
        } catch {
          // ignore
        }
      };
    }

    setWsState('off');
    setWsProviderLabel('');
    setWsHintZh('');
    return undefined;
  }, [symbol, market, autoRefresh, streamPrefs]);

  // 智慧輪詢節奏：
  // - WebSocket 毫秒連線中：台股每 30 秒補 VWAP/漲跌停，美股每 10 秒補 Nasdaq 買賣一檔與 VWAP
  // - 未用 WebSocket 或備援模式：開盤每 3 秒即時刷新、休市每 30 秒降頻
  const isWsLive = wsState === 'live';
  const pollMs = isWsLive
    ? market === 'US'
      ? 10000
      : 30000
    : isLiveSession
      ? 3000
      : 30000;

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => fetchIntraday(true, isWsLive), pollMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, autoRefresh, pollMs, isWsLive]);

  if (market === 'FX') return null;

  if (loading && !info) {
    return (
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex items-center justify-center gap-2 text-xs text-slate-400 min-h-[120px]">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
        載入即時盤口五檔與交易明細...
      </div>
    );
  }

  if (!info) {
    return (
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-500 text-center">
        暫無此標的之盤中五檔資料
      </div>
    );
  }

  const isSidebar = layout === 'sidebar';

  const buyBarClass = redUp ? 'bg-rose-500' : 'bg-emerald-500';
  const sellBarClass = redUp ? 'bg-emerald-500' : 'bg-rose-500';
  const buyDepthBg = redUp ? 'bg-rose-500/20' : 'bg-emerald-500/20';
  const sellDepthBg = redUp ? 'bg-emerald-500/20' : 'bg-rose-500/20';
  const buyTextClass = redUp ? 'text-rose-400' : 'text-emerald-400';
  const sellTextClass = redUp ? 'text-emerald-400' : 'text-rose-400';
  const flashUpRing = redUp
    ? 'ring-1 ring-rose-400/70 bg-rose-500/15'
    : 'ring-1 ring-emerald-400/70 bg-emerald-500/15';
  const flashDownRing = redUp
    ? 'ring-1 ring-emerald-400/70 bg-emerald-500/15'
    : 'ring-1 ring-rose-400/70 bg-rose-500/15';

  const ob = info.orderBook;
  const l1 = info.level1Quote;
  const maxObVol = ob
    ? Math.max(
        1,
        ...ob.bids.map((b) => b.volumeLots),
        ...ob.asks.map((a) => a.volumeLots)
      )
    : 1;

  const buyPct = info.buyPressurePct ?? ob?.bidRatioPct ?? l1?.bidRatioPct ?? 50;
  const sellPct = Number((100 - buyPct).toFixed(1));

  const vwapDiffPct =
    info.price && info.vwap && info.vwap > 0
      ? Number((((info.price - info.vwap) / info.vwap) * 100).toFixed(2))
      : null;

  const twSpread =
    ob?.bids[0]?.price && ob?.asks[0]?.price
      ? Number((ob.asks[0].price - ob.bids[0].price).toFixed(2))
      : null;

  const showBook = paneMode === 'both' || paneMode === 'book';
  const showTicks = paneMode === 'both' || paneMode === 'ticks';

  const boardBadge =
    info.market === 'TW'
      ? info.board === 'otc'
        ? '上櫃五檔'
        : '上市五檔'
      : l1
        ? '買賣一檔 L1'
        : '分時力道';

  const renderOrderBookSection = () => (
    <div className="bg-slate-900/75 border border-slate-800/80 rounded-xl p-2.5 space-y-2">
      <div className="flex items-center justify-between text-[11px] gap-1">
        <span className="font-bold text-slate-200 flex items-center gap-1 truncate">
          {ob || l1 ? (
            <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : (
            <Gauge className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span className="truncate">
            {ob ? '買賣五檔（張）' : l1 ? '即時最佳買賣一檔 (L1)' : '盤中買賣力道'}
          </span>
        </span>
        <span className="text-[10px] font-mono text-slate-400 shrink-0">
          買 {buyPct}% / 賣 {sellPct}%
        </span>
      </div>

      {/* 委買／委賣力道進度條 */}
      <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800">
        <div style={{ width: `${buyPct}%` }} className={`${buyBarClass} transition-all duration-300`} />
        <div style={{ width: `${sellPct}%` }} className={`${sellBarClass} transition-all duration-300`} />
      </div>

      {ob && (ob.bids.length > 0 || ob.asks.length > 0) ? (
        <>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-0.5">
            {/* 委買五檔 */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-500 px-1">
                <span>委買張</span>
                <span>委買價</span>
              </div>
              {[0, 1, 2, 3, 4].map((idx) => {
                const lv = ob.bids[idx];
                const barW = lv ? Math.min(100, (lv.volumeLots / maxObVol) * 100) : 0;
                const fl = changedLevels[`b-${idx}`];
                return (
                  <div
                    key={`b-${idx}`}
                    className={`relative flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/70 overflow-hidden font-mono tabular-nums transition-colors duration-300 ${
                      fl === 'up' ? flashUpRing : fl === 'down' ? flashDownRing : ''
                    }`}
                  >
                    <div
                      style={{ width: `${barW}%` }}
                      className={`absolute right-0 top-0 bottom-0 ${buyDepthBg} pointer-events-none transition-all duration-300`}
                    />
                    <span className="relative text-slate-200 text-[11px]">
                      {lv ? lv.volumeLots.toLocaleString() : '—'}
                    </span>
                    <span className={`relative font-semibold ${buyTextClass}`}>
                      {lv ? formatRawNumber(lv.price) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 委賣五檔 */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-500 px-1">
                <span>委賣價</span>
                <span>委賣張</span>
              </div>
              {[0, 1, 2, 3, 4].map((idx) => {
                const lv = ob.asks[idx];
                const barW = lv ? Math.min(100, (lv.volumeLots / maxObVol) * 100) : 0;
                const fl = changedLevels[`a-${idx}`];
                return (
                  <div
                    key={`a-${idx}`}
                    className={`relative flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/70 overflow-hidden font-mono tabular-nums transition-colors duration-300 ${
                      fl === 'up' ? flashUpRing : fl === 'down' ? flashDownRing : ''
                    }`}
                  >
                    <div
                      style={{ width: `${barW}%` }}
                      className={`absolute left-0 top-0 bottom-0 ${sellDepthBg} pointer-events-none transition-all duration-300`}
                    />
                    <span className={`relative font-semibold ${sellTextClass}`}>
                      {lv ? formatRawNumber(lv.price) : '—'}
                    </span>
                    <span className="relative text-slate-200 text-[11px]">
                      {lv ? lv.volumeLots.toLocaleString() : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/70 font-mono">
            <span>
              總委買 <strong className={buyTextClass}>{ob.totalBidLots.toLocaleString()}</strong>
            </span>
            {twSpread !== null && <span className="text-slate-500">價差 {twSpread}</span>}
            <span>
              總委賣 <strong className={sellTextClass}>{ob.totalAskLots.toLocaleString()}</strong>
            </span>
          </div>
        </>
      ) : l1 ? (
        <div className="space-y-2 pt-0.5">
          <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 font-sans">最佳買一 (Bid)</div>
              <div className={`text-sm font-bold mt-0.5 ${buyTextClass}`}>
                {l1.bidPrice ? formatRawNumber(l1.bidPrice) : '—'}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                量：{l1.bidSize > 0 ? `${l1.bidSize.toLocaleString()} 股` : '—'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 font-sans">最佳賣一 (Ask)</div>
              <div className={`text-sm font-bold mt-0.5 ${sellTextClass}`}>
                {l1.askPrice ? formatRawNumber(l1.askPrice) : '—'}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                量：{l1.askSize > 0 ? `${l1.askSize.toLocaleString()} 股` : '—'}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <span>
              買賣價差：
              <strong className="font-mono text-slate-200 ml-0.5">
                {l1.spread !== null ? `$${l1.spread.toFixed(2)}` : '—'}
                {l1.spreadPct !== null ? ` (${l1.spreadPct}%)` : ''}
              </strong>
            </span>
            <span className="text-emerald-300 font-semibold">
              {l1.isRealTime ? '● 即時報價' : '延遲參考'}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            美股五檔深度 (Level 2) 屬交易所付費授權；免費版提供最佳買賣一檔，點擊上方「⚡ 毫秒串流」可再接 Finnhub 免費逐筆。
          </p>
        </div>
      ) : (
        <div className="pt-1 space-y-1.5 text-[11px] text-slate-400">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
              <div className="text-[10px] text-slate-500">相對均價</div>
              <div className="font-semibold text-slate-200 mt-0.5">
                {vwapDiffPct === null
                  ? '—'
                  : vwapDiffPct >= 0.2
                    ? '站穩均價之上'
                    : vwapDiffPct <= -0.2
                      ? '壓於均價之下'
                      : '貼近均價震盪'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
              <div className="text-[10px] text-slate-500">盤中動能</div>
              <div
                className={`font-semibold mt-0.5 ${
                  buyPct >= 52 ? buyTextClass : buyPct <= 48 ? sellTextClass : 'text-slate-300'
                }`}
              >
                {buyPct >= 55 ? '買盤主動' : buyPct <= 45 ? '賣壓偏重' : '多空均衡'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderTicksSection = () => (
    <div className="bg-slate-900/75 border border-slate-800/80 rounded-xl p-2.5 flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between text-[11px] mb-1.5 gap-1">
        <span className="font-bold text-slate-200 flex items-center gap-1 truncate">
          <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="truncate">{info.ticksSourceZh || '即時成交明細'}</span>
        </span>
        <span className="text-[10px] text-slate-500 shrink-0">{info.recentTicks.length} 筆</span>
      </div>

      {info.recentTicks.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-[11px] text-slate-500 py-5 text-center">
          目前非撮合時段或尚無新成交，開盤自動即時更新
        </div>
      ) : (
        <div
          className={`overflow-y-auto divide-y divide-slate-800/60 text-[11px] font-mono tabular-nums ${
            isSidebar
              ? paneMode === 'ticks'
                ? 'max-h-[380px]'
                : 'max-h-[215px]'
              : 'max-h-[220px]'
          }`}
        >
          <div className="grid grid-cols-12 text-[10px] text-slate-500 pb-1 px-1 sticky top-0 bg-slate-900/95">
            <span className="col-span-4">時間</span>
            <span className="col-span-3 text-right">成交價</span>
            <span className="col-span-3 text-right">量({info.recentTicks[0]?.unitZh || ''})</span>
            <span className="col-span-2 text-right">盤</span>
          </div>
          {info.recentTicks.map((tk, i) => {
            const isBigLot =
              (info.market === 'TW' && tk.volume >= 30) ||
              (info.market === 'US' && tk.volume >= 500);
            return (
              <div
                key={`${tk.time}-${tk.price}-${i}`}
                className={`grid grid-cols-12 items-center py-1 px-1 hover:bg-slate-800/40 ${
                  isBigLot ? 'bg-amber-500/5' : ''
                }`}
              >
                <span className="col-span-4 text-slate-400 truncate">
                  {tk.time}
                  {tk.sessionZh && tk.sessionZh !== '盤中' && tk.sessionZh !== '即時' && (
                    <span
                      className={`ml-1 text-[9px] font-sans ${
                        tk.sessionZh === '毫秒' ? 'text-emerald-400 font-bold' : 'text-amber-400/90'
                      }`}
                    >
                      {tk.sessionZh}
                    </span>
                  )}
                </span>
                <span
                  className={`col-span-3 text-right font-semibold ${
                    tk.side === 'buy'
                      ? buyTextClass
                      : tk.side === 'sell'
                        ? sellTextClass
                        : 'text-slate-200'
                  }`}
                >
                  {formatRawNumber(tk.price)}
                </span>
                <span
                  className={`col-span-3 text-right ${
                    isBigLot ? 'text-amber-300 font-bold' : 'text-slate-300'
                  }`}
                >
                  {tk.volume > 0 ? tk.volume.toLocaleString() : '—'}
                </span>
                <span className="col-span-2 text-right">
                  <span
                    className={`px-1 py-0.5 rounded text-[9px] font-bold font-sans ${
                      tk.side === 'buy'
                        ? `${buyDepthBg} ${buyTextClass}`
                        : tk.side === 'sell'
                          ? `${sellDepthBg} ${sellTextClass}`
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {tk.side === 'buy' ? '外' : tk.side === 'sell' ? '內' : '平'}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        className={`bg-slate-950/85 border border-slate-800 rounded-xl ${
          isSidebar ? 'p-3 space-y-2.5 flex flex-col h-full' : 'p-4 space-y-3.5'
        } transition-all duration-300 ${
          priceFlash === 'up' ? flashUpRing : priceFlash === 'down' ? flashDownRing : ''
        }`}
      >
        {/* 標題列與盤中時段燈號 + 毫秒串流設定按鈕 */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Radio
              className={`w-3.5 h-3.5 ${
                isWsLive || isLiveSession ? 'text-emerald-400 animate-pulse' : 'text-slate-400'
              }`}
            />
            <h3 className="text-xs font-bold text-white">即時盤口</h3>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                info.sessionState === 'OPEN'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : info.sessionState === 'PRE_MARKET' || info.sessionState === 'POST_MARKET'
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  info.sessionState === 'OPEN'
                    ? 'bg-emerald-400 animate-pulse'
                    : info.sessionState === 'PRE_MARKET' || info.sessionState === 'POST_MARKET'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-slate-500'
                }`}
              />
              {info.sessionLabelZh}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-sky-300 font-semibold">
              {boardBadge}
            </span>
            {info.limitStatus === 'near_limit_up' && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[10px] font-bold">
                逼近漲停
              </span>
            )}
            {info.limitStatus === 'near_limit_down' && (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold">
                逼近跌停
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold transition-colors ${
                wsState === 'live'
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                  : wsState === 'fallback'
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
                    : 'bg-slate-900 border-slate-700 text-amber-300 hover:border-amber-400/60'
              }`}
              title={wsHintZh || '設定個人免費富果／Finnhub API Key 開通毫秒級 WebSocket 串流'}
            >
              <Zap className="w-2.5 h-2.5" />
              {wsState === 'live'
                ? wsProviderLabel
                : wsState === 'connecting'
                  ? '連線中'
                  : wsState === 'fallback'
                    ? wsProviderLabel || '3s備援'
                    : '毫秒設定'}
            </button>
            <Clock className="w-3 h-3 text-slate-500" />
            <span className="font-mono">
              {info.tzLabelZh} {info.localTime || '--:--'}
            </span>
            <button
              type="button"
              onClick={() => fetchIntraday(true, false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300"
              title="立即刷新盤口五檔與交易明細"
            >
              <RefreshCw className={`w-2.5 h-2.5 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
              {isWsLive ? 'WS' : isLiveSession ? '3s' : '刷新'}
            </button>
          </div>
        </div>

        {/* 備援提示條（僅在金鑰連線異常自動退回 3s 時顯示） */}
        {wsState === 'fallback' && wsHintZh && (
          <div className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-200 flex items-center justify-between gap-2">
            <span>{wsHintZh}</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="underline text-amber-300 shrink-0"
            >
              檢查金鑰
            </button>
          </div>
        )}

        {/* 美股盤前／盤後延伸交易即時報價卡 */}
        {info.extendedPrice && info.extendedLabelZh && (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 font-bold text-[10px]">
                {info.extendedLabelZh}
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {formatRawNumber(info.extendedPrice)}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${getMoveTextClass(
                  info.extendedChange ?? 0,
                  redUp
                )}`}
              >
                {formatSigned(info.extendedChange ?? 0)} ({formatSigned(info.extendedChangePercent ?? 0)}%)
              </span>
            </div>
            <span className="text-[10px] text-amber-200/80 font-mono">美東 {info.extendedTime}</span>
          </div>
        )}

        {/* 核心盤中即時指標條 */}
        <div className={`grid gap-1.5 text-[11px] ${isSidebar ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
            <div className="text-[10px] text-slate-400">盤中均價 VWAP</div>
            <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
              <span className="font-bold text-white">
                {info.vwap ? formatRawNumber(info.vwap) : '—'}
              </span>
              {vwapDiffPct !== null && (
                <span className={`text-[10px] ${getMoveTextClass(vwapDiffPct, redUp)}`}>
                  {formatSigned(vwapDiffPct)}%
                </span>
              )}
            </div>
          </div>

          {info.market === 'TW' ? (
            <>
              <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                <div className="text-[10px] text-slate-400">漲停 / 跌停價</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums">
                  <span className={buyTextClass}>
                    {info.limitUp ? formatRawNumber(info.limitUp) : '—'}
                  </span>
                  <span className="text-slate-600 mx-0.5">/</span>
                  <span className={sellTextClass}>
                    {info.limitDown ? formatRawNumber(info.limitDown) : '—'}
                  </span>
                </div>
              </div>
              {!isSidebar && (
                <>
                  <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                    <div className="text-[10px] text-slate-400">累積成交張數</div>
                    <div className="mt-0.5 font-mono font-bold text-white tabular-nums">
                      {info.totalLots !== undefined ? `${info.totalLots.toLocaleString()} 張` : '—'}
                    </div>
                  </div>
                  <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                    <div className="text-[10px] text-slate-400">五檔委買 / 委賣</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      <span className={buyTextClass}>{ob ? ob.totalBidLots.toLocaleString() : '—'}</span>
                      <span className="text-slate-600 mx-0.5">/</span>
                      <span className={sellTextClass}>{ob ? ob.totalAskLots.toLocaleString() : '—'}</span>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                <div className="text-[10px] text-slate-400">今日累積量</div>
                <div className="mt-0.5 font-mono font-bold text-white tabular-nums">
                  {info.volumeShares ? formatVolume(info.volumeShares) : '—'}
                </div>
              </div>
              {!isSidebar && (
                <>
                  <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                    <div className="text-[10px] text-slate-400">盤中高低點</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-200 tabular-nums">
                      {info.low ? formatRawNumber(info.low) : '—'} -{' '}
                      {info.high ? formatRawNumber(info.high) : '—'}
                    </div>
                  </div>
                  <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg px-2 py-1.5">
                    <div className="text-[10px] text-slate-400">盤中買賣力道</div>
                    <div className="mt-0.5 font-mono font-bold tabular-nums">
                      <span className={buyPct >= 50 ? buyTextClass : sellTextClass}>
                        買 {buyPct}% / 賣 {sellPct}%
                      </span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* 側欄模式切換分頁：同看 / 單看五檔 / 單看明細 */}
        {isSidebar && (
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-semibold">
            {(
              [
                { id: 'both', label: '五檔＋明細' },
                { id: 'book', label: info.market === 'TW' ? '五檔盤口' : '買賣一檔' },
                { id: 'ticks', label: '成交明細' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPaneMode(tab.id)}
                className={`py-1 rounded-md transition-colors ${
                  paneMode === tab.id
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* 內容區：側欄垂直堆疊 / 寬版雙欄 */}
        {isSidebar ? (
          <div className="space-y-2.5 flex-1 flex flex-col min-h-0">
            {showBook && renderOrderBookSection()}
            {showTicks && renderTicksSection()}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-7">{renderOrderBookSection()}</div>
            <div className="lg:col-span-5">{renderTicksSection()}</div>
          </div>
        )}
      </div>

      {/* 60 秒開通精靈設定視窗 */}
      <StreamSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
};
