import React, { useEffect, useState } from 'react';
import { Activity, Clock, Gauge, Layers, Radio, RefreshCw } from 'lucide-react';
import type { IntradayInfo } from '../types';
import { formatRawNumber, formatSigned, formatVolume, getMoveTextClass } from '../lib/format';

interface IntradayPanelProps {
  symbol: string;
  market: string;
  redUp: boolean;
  autoRefresh: boolean;
  onLiveQuoteTick?: (info: IntradayInfo) => void;
}

export const IntradayPanel: React.FC<IntradayPanelProps> = ({
  symbol,
  market,
  redUp,
  autoRefresh,
  onLiveQuoteTick,
}) => {
  const [info, setInfo] = useState<IntradayInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchIntraday = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch(`/api/intraday/${encodeURIComponent(symbol)}`);
      if (!res.ok) return;
      const json = await res.json();
      if (json?.intraday) {
        setInfo(json.intraday);
        onLiveQuoteTick?.(json.intraday);
      }
    } catch {
      // 忽略單次背景輪詢失敗，下一個 5 秒自動重試
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setInfo(null);
    fetchIntraday(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => fetchIntraday(true), 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, autoRefresh]);

  if (market === 'FX') return null;

  if (loading && !info) {
    return (
      <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 flex items-center gap-2 text-xs text-slate-400">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
        載入盤中即時五檔與分時成交明細...
      </div>
    );
  }

  if (!info) return null;

  const isLiveSession =
    info.sessionState === 'OPEN' ||
    info.sessionState === 'PRE_MARKET' ||
    info.sessionState === 'POST_MARKET';

  const buyBarClass = redUp ? 'bg-rose-500' : 'bg-emerald-500';
  const sellBarClass = redUp ? 'bg-emerald-500' : 'bg-rose-500';
  const buyDepthBg = redUp ? 'bg-rose-500/20' : 'bg-emerald-500/20';
  const sellDepthBg = redUp ? 'bg-emerald-500/20' : 'bg-rose-500/20';
  const buyTextClass = redUp ? 'text-rose-400' : 'text-emerald-400';
  const sellTextClass = redUp ? 'text-emerald-400' : 'text-rose-400';

  const ob = info.orderBook;
  const maxObVol = ob
    ? Math.max(
        1,
        ...ob.bids.map((b) => b.volumeLots),
        ...ob.asks.map((a) => a.volumeLots)
      )
    : 1;

  const buyPct = info.buyPressurePct ?? ob?.bidRatioPct ?? 50;
  const sellPct = Number((100 - buyPct).toFixed(1));

  const vwapDiffPct =
    info.price && info.vwap && info.vwap > 0
      ? Number((((info.price - info.vwap) / info.vwap) * 100).toFixed(2))
      : null;

  return (
    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3.5">
      {/* 標題列與盤中時段燈號 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio
            className={`w-4 h-4 ${isLiveSession ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`}
          />
          <h3 className="text-sm font-bold text-white">盤中即時資訊</h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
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
          {info.limitStatus === 'near_limit_up' && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[10px] font-bold">
              逼近漲停
            </span>
          )}
          {info.limitStatus === 'near_limit_down' && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold">
              逼近跌停
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span className="font-mono">
            {info.tzLabelZh} {info.localTime || '--:--'}
          </span>
          <button
            type="button"
            onClick={() => fetchIntraday(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300"
            title="立即刷新盤中五檔與逐筆成交"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
            5s 即時
          </button>
        </div>
      </div>

      {/* 美股盤前／盤後延伸交易即時報價卡 */}
      {info.extendedPrice && info.extendedLabelZh && (
        <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 font-bold text-[10px]">
              {info.extendedLabelZh}
            </span>
            <span className="font-mono font-bold text-white text-sm tabular-nums">
              {formatRawNumber(info.extendedPrice)}
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${getMoveTextClass(
                info.extendedChange ?? 0,
                redUp
              )}`}
            >
              {formatSigned(info.extendedChange ?? 0)} (
              {formatSigned(info.extendedChangePercent ?? 0)}%)
            </span>
          </div>
          <span className="text-[11px] text-amber-200/80 font-mono">
            美東 {info.extendedTime} 延伸時段報價
          </span>
        </div>
      )}

      {/* 核心盤中即時指標條 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
          <div className="text-[11px] text-slate-400">盤中均價 (VWAP)</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono font-bold text-white tabular-nums">
              {info.vwap ? formatRawNumber(info.vwap) : '—'}
            </span>
            {vwapDiffPct !== null && (
              <span
                className={`text-[10px] font-mono ${getMoveTextClass(vwapDiffPct, redUp)}`}
              >
                ({formatSigned(vwapDiffPct)}%)
              </span>
            )}
          </div>
        </div>

        {info.market === 'TW' ? (
          <>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">漲停 / 跌停價</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                <span className={buyTextClass}>
                  {info.limitUp ? formatRawNumber(info.limitUp) : '—'}
                </span>
                <span className="text-slate-600 mx-1">/</span>
                <span className={sellTextClass}>
                  {info.limitDown ? formatRawNumber(info.limitDown) : '—'}
                </span>
              </div>
            </div>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">累積成交張數</div>
              <div className="mt-0.5 font-mono font-bold text-white tabular-nums">
                {info.totalLots !== undefined ? `${info.totalLots.toLocaleString()} 張` : '—'}
              </div>
            </div>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">五檔委買 / 委賣</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                <span className={buyTextClass}>{ob ? ob.totalBidLots.toLocaleString() : '—'}</span>
                <span className="text-slate-600 mx-1">/</span>
                <span className={sellTextClass}>{ob ? ob.totalAskLots.toLocaleString() : '—'}</span>
                <span className="text-[10px] text-slate-500 ml-0.5">張</span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">盤中高低點</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-200 tabular-nums">
                {info.low ? formatRawNumber(info.low) : '—'} -{' '}
                {info.high ? formatRawNumber(info.high) : '—'}
              </div>
            </div>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">今日累積成交量</div>
              <div className="mt-0.5 font-mono font-bold text-white tabular-nums">
                {info.volumeShares ? formatVolume(info.volumeShares) : '—'}
              </div>
            </div>
            <div className="bg-slate-900/85 border border-slate-800/80 rounded-lg p-2.5">
              <div className="text-[11px] text-slate-400">盤中買盤動能</div>
              <div className="mt-0.5 font-mono font-bold tabular-nums">
                <span className={buyPct >= 50 ? buyTextClass : sellTextClass}>
                  買 {buyPct}% / 賣 {sellPct}%
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 下半部雙欄：左＝五檔委買委賣掛單簿／買賣力道；右＝即時逐筆分時成交明細 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* 左欄：委買委賣五檔（台股）或 盤中買賣力道儀表（美股） */}
        <div className="lg:col-span-7 bg-slate-900/75 border border-slate-800/80 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              {ob ? <Layers className="w-3.5 h-3.5 text-amber-400" /> : <Gauge className="w-3.5 h-3.5 text-amber-400" />}
              {ob ? '即時五檔委買／委賣（單位：張）' : '盤中內外盤買賣力道分佈'}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              買盤 {buyPct}% vs 賣盤 {sellPct}%
            </span>
          </div>

          {/* 力道紅綠對比條 */}
          <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-800">
            <div style={{ width: `${buyPct}%` }} className={`${buyBarClass} transition-all duration-300`} />
            <div style={{ width: `${sellPct}%` }} className={`${sellBarClass} transition-all duration-300`} />
          </div>

          {ob && (ob.bids.length > 0 || ob.asks.length > 0) ? (
            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              {/* 委買五檔 */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-500 px-1.5">
                  <span>委買張數</span>
                  <span>委買價</span>
                </div>
                {[0, 1, 2, 3, 4].map((idx) => {
                  const lv = ob.bids[idx];
                  const barW = lv ? Math.min(100, (lv.volumeLots / maxObVol) * 100) : 0;
                  return (
                    <div
                      key={`b-${idx}`}
                      className="relative flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/60 overflow-hidden font-mono tabular-nums"
                    >
                      <div
                        style={{ width: `${barW}%` }}
                        className={`absolute right-0 top-0 bottom-0 ${buyDepthBg} pointer-events-none`}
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
                <div className="flex justify-between text-[10px] text-slate-500 px-1.5">
                  <span>委賣價</span>
                  <span>委賣張數</span>
                </div>
                {[0, 1, 2, 3, 4].map((idx) => {
                  const lv = ob.asks[idx];
                  const barW = lv ? Math.min(100, (lv.volumeLots / maxObVol) * 100) : 0;
                  return (
                    <div
                      key={`a-${idx}`}
                      className="relative flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/60 overflow-hidden font-mono tabular-nums"
                    >
                      <div
                        style={{ width: `${barW}%` }}
                        className={`absolute left-0 top-0 bottom-0 ${sellDepthBg} pointer-events-none`}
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
          ) : (
            <div className="pt-1 space-y-2 text-xs text-slate-400">
              <p className="text-[11px] leading-relaxed">
                美股公開即時來源不提供 Level 2 五檔委託簿，系統已即時以今日 1 分鐘分時量能估算買賣盤推升力道，並計算盤中均價（VWAP）：
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-500">相對均價狀態</div>
                  <div className="font-semibold text-slate-200 mt-0.5">
                    {vwapDiffPct === null
                      ? '—'
                      : vwapDiffPct >= 0.2
                        ? '站穩均價之上（盤中偏強）'
                        : vwapDiffPct <= -0.2
                          ? '壓於均價之下（盤中偏弱）'
                          : '緊貼盤中均價震盪'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-500">盤中量能偏向</div>
                  <div className={`font-semibold mt-0.5 ${buyPct >= 52 ? buyTextClass : buyPct <= 48 ? sellTextClass : 'text-slate-300'}`}>
                    {buyPct >= 55 ? '主動買盤主導' : buyPct <= 45 ? '獲利賣壓較重' : '多空量能均衡'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 右欄：最新盤中即時分時／逐筆成交明細 */}
        <div className="lg:col-span-5 bg-slate-900/75 border border-slate-800/80 rounded-xl p-3 flex flex-col">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-400" />
              {info.market === 'TW' ? '即時撮合明細' : '分時逐筆成交流 (1m)'}
            </span>
            <span className="text-[10px] text-slate-500">最新 {info.recentTicks.length} 筆</span>
          </div>

          {info.recentTicks.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[11px] text-slate-500 py-6">
              目前非撮合尖峰或尚無新逐筆，每 5 秒自動累積紀錄
            </div>
          ) : (
            <div className="overflow-y-auto max-h-[195px] divide-y divide-slate-800/60 text-[11px] font-mono tabular-nums">
              <div className="grid grid-cols-4 text-[10px] text-slate-500 pb-1 px-1">
                <span>時間</span>
                <span className="text-right">成交價</span>
                <span className="text-right">量 ({info.recentTicks[0]?.unitZh || ''})</span>
                <span className="text-right">方向</span>
              </div>
              {info.recentTicks.map((tk, i) => (
                <div
                  key={`${tk.time}-${i}`}
                  className="grid grid-cols-4 items-center py-1 px-1 hover:bg-slate-800/40"
                >
                  <span className="text-slate-400">
                    {tk.time}
                    {tk.sessionZh !== '盤中' && (
                      <span className="ml-1 text-[9px] text-amber-400">{tk.sessionZh}</span>
                    )}
                  </span>
                  <span
                    className={`text-right font-semibold ${
                      tk.side === 'buy'
                        ? buyTextClass
                        : tk.side === 'sell'
                          ? sellTextClass
                          : 'text-slate-200'
                    }`}
                  >
                    {formatRawNumber(tk.price)}
                  </span>
                  <span className="text-right text-slate-300">
                    {tk.volume > 0 ? tk.volume.toLocaleString() : '—'}
                  </span>
                  <span className="text-right">
                    <span
                      className={`px-1 py-0.5 rounded text-[9px] font-bold ${
                        tk.side === 'buy'
                          ? `${buyDepthBg} ${buyTextClass}`
                          : tk.side === 'sell'
                            ? `${sellDepthBg} ${sellTextClass}`
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {tk.side === 'buy' ? '外盤買' : tk.side === 'sell' ? '內盤賣' : '中性'}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
