import React from 'react';
import { Cloud, GitMerge, Layers, ShieldCheck, Sparkles, TrendingUp, Waves } from 'lucide-react';
import type { TechnicalSummary } from '../types';
import { formatCandleTime, formatRawNumber, formatSigned, getRatingBadgeClass } from '../lib/format';

interface TechnicalSummaryPanelProps {
  technical: TechnicalSummary;
  redUp: boolean;
}

const LEVELS = [
  { code: 'strong_sell', label: '強力賣出' },
  { code: 'sell', label: '賣出' },
  { code: 'neutral', label: '中立' },
  { code: 'buy', label: '買進' },
  { code: 'strong_buy', label: '強力買進' },
];

export const TechnicalSummaryPanel: React.FC<TechnicalSummaryPanelProps> = ({
  technical,
  redUp,
}) => {
  const {
    overall,
    movingAveragesSummary,
    oscillatorsSummary,
    movingAverages,
    oscillators,
    pivots,
    bollinger,
    tdSequential,
    ichimoku,
    emaRibbon,
    vegasTunnel,
    supertrend,
    nxRibbon,
  } = technical;

  const td = tdSequential?.summary;
  const boll = bollinger?.summary;
  const ichi = ichimoku?.summary;
  const ribbon = emaRibbon?.summary;
  const vegas = vegasTunnel?.summary;
  const st = supertrend?.summary;
  const nx = nxRibbon?.summary;

  const actionColor = (action: 'buy' | 'sell' | 'neutral') => {
    if (action === 'buy') return redUp ? 'text-rose-400' : 'text-emerald-400';
    if (action === 'sell') return redUp ? 'text-emerald-400' : 'text-rose-400';
    return 'text-amber-300';
  };

  const actionBadge = (action: 'buy' | 'sell' | 'neutral') => {
    if (action === 'buy') {
      return redUp
        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
    }
    if (action === 'sell') {
      return redUp
        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
        : 'bg-rose-500/15 border-rose-500/40 text-rose-300';
    }
    return 'bg-amber-500/15 border-amber-500/35 text-amber-300';
  };

  const pctBClamped = boll ? Math.max(0, Math.min(100, boll.percentB * 100)) : 50;

  return (
    <div className="space-y-5">
      {/* Summary Gauge Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-300">技術分析總評（依所選 K 線週期即時演算）</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              綜合移動平均線（MA5–MA200）、五大趨勢飄帶、神奇九轉、布林通道與震盪指標即時演算
            </p>
          </div>
          <span
            className={`px-4 py-1.5 rounded-lg border text-base font-bold ${getRatingBadgeClass(
              overall.code,
              redUp
            )}`}
          >
            {overall.labelZh}
          </span>
        </div>

        {/* 5-segment gauge bar */}
        <div className="grid grid-cols-5 gap-1.5 mb-4">
          {LEVELS.map((lvl) => {
            const active = overall.code === lvl.code;
            return (
              <div
                key={lvl.code}
                className={`text-center py-2 rounded-lg text-xs font-semibold border transition-all ${
                  active
                    ? getRatingBadgeClass(lvl.code, redUp) + ' ring-1 ring-white/20 scale-[1.02]'
                    : 'bg-slate-950/70 border-slate-800 text-slate-500'
                }`}
              >
                {lvl.label}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between">
            <span className="text-slate-400">綜合訊號統計</span>
            <span className="font-mono tabular-nums">
              <span className={actionColor('buy')}>買進 {overall.buy}</span> ·{' '}
              <span className="text-amber-300">中立 {overall.neutral}</span> ·{' '}
              <span className={actionColor('sell')}>賣出 {overall.sell}</span>
            </span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between">
            <span className="text-slate-400">移動平均線</span>
            <span className="font-semibold text-slate-200">
              {movingAveragesSummary.labelZh}（買 {movingAveragesSummary.buy} / 賣{' '}
              {movingAveragesSummary.sell}）
            </span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between">
            <span className="text-slate-400">趨勢飄帶與技術指標</span>
            <span className="font-semibold text-slate-200">
              {oscillatorsSummary.labelZh}（買 {oscillatorsSummary.buy} / 賣{' '}
              {oscillatorsSummary.sell}）
            </span>
          </div>
        </div>
      </div>

      {/* Four Trend Ribbons & Clouds Diagnostic Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. 一目均衡表雲帶 */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-emerald-400" />
                一目均衡表雲帶 (Ichimoku 9/26/52)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                雲帶向右延伸 26 日，站上雲上為多頭支撐、入雲為盤整震盪
              </p>
            </div>
            {ichi && (
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${actionBadge(
                  ichi.action
                )}`}
              >
                {ichi.actionZh}
              </span>
            )}
          </div>
          {ichi ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-4 gap-2 font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-sky-300">轉換線(9)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(ichi.tenkan)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-orange-300">基準線(26)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(ichi.kijun)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-emerald-300">先行帶 A</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(ichi.spanA)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-rose-300">先行帶 B</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(ichi.spanB)}</div>
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1">
                <div className="text-slate-100 font-medium">{ichi.positionZh}</div>
                <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-1">
                  <span>{ichi.tkCrossZh}</span>
                  <span className={ichi.isBullCloud ? 'text-emerald-300' : 'text-rose-300'}>
                    {ichi.futureCloudZh}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">需至少 52 根 K 棒計算一目均衡表</div>
          )}
        </div>

        {/* 2. EMA 彩虹飄帶 */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-orange-400" />
                EMA 彩虹均線飄帶 (EMA 8 → 120)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                10 條漸層細線構成，趨勢強時扇形發散、盤整變盤時糾結如麻花
              </p>
            </div>
            {ribbon && (
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${actionBadge(
                  ribbon.action
                )}`}
              >
                {ribbon.actionZh}
              </span>
            )}
          </div>
          {ribbon ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-yellow-300">
                    最快線 EMA{ribbon.fastPeriod}
                  </div>
                  <div className="text-white font-semibold mt-0.5">
                    {formatRawNumber(ribbon.fastValue)}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-indigo-300">
                    最慢線 EMA{ribbon.slowPeriod}
                  </div>
                  <div className="text-white font-semibold mt-0.5">
                    {formatRawNumber(ribbon.slowValue)}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-slate-400">飄帶發散度</div>
                  <div className="text-amber-300 font-semibold mt-0.5">
                    {formatSigned(ribbon.spreadPct)}%
                  </div>
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between">
                <span className="text-slate-100 font-medium">{ribbon.stateZh}</span>
                <span className="text-[11px] font-mono text-slate-400">
                  多頭序 {ribbon.bullPairs}/{ribbon.totalPairs}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">K 線資料不足計算 EMA 飄帶</div>
          )}
        </div>

        {/* 3. Vegas 維加斯隧道 */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <GitMerge className="w-4 h-4 text-cyan-400" />
                Vegas 維加斯隧道 (EMA 144 / 169)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                雙線波段支撐軌道＋EMA12 過濾線，切至 3 年日線可加看 EMA 576/676
              </p>
            </div>
            {vegas && (
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${actionBadge(
                  vegas.action
                )}`}
              >
                {vegas.actionZh}
              </span>
            )}
          </div>
          {vegas ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-yellow-200">過濾線 EMA12</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(vegas.ema12)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-cyan-300">隧道 EMA144</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(vegas.ema144)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-cyan-300">隧道 EMA169</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(vegas.ema169)}</div>
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1">
                <div className="text-slate-100 font-medium">{vegas.positionZh}</div>
                {vegas.ema576 !== null && (
                  <div className="text-[11px] font-mono text-purple-300">
                    長週期大隧道：EMA576 {formatRawNumber(vegas.ema576)} / EMA676{' '}
                    {formatRawNumber(vegas.ema676)}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">
              需至少 169 根 K 棒（請在圖表切換至「1年」或「3年日線」檢視 Vegas 隧道）
            </div>
          )}
        </div>

        {/* 4. 超級趨勢 Supertrend */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                超級趨勢 (Supertrend 10, 3)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                單邊跟隨的動態移動停利／停損線，跌破即翻轉至另一側變色
              </p>
            </div>
            {st && (
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${actionBadge(
                  st.action
                )}`}
              >
                {st.actionZh}
              </span>
            )}
          </div>
          {st ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-slate-400">當前方向</div>
                  <div
                    className={`font-sans font-bold mt-0.5 ${
                      st.direction === 1 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {st.direction === 1 ? '多頭 (綠帶)' : '空頭 (紅帶)'}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-teal-300">移動停利／反壓價</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(st.value)}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-slate-400">與現價距離</div>
                  <div className="text-amber-300 font-semibold mt-0.5">
                    {formatSigned(st.distancePct)}%
                  </div>
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-slate-100 font-medium">
                {st.statusZh}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">K 線資料不足計算超級趨勢</div>
          )}
        </div>

        {/* 5. NX 黃藍梯子／飄帶 */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3 lg:col-span-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-sky-400" />
                NX 黃藍梯子／飄帶 (短梯 H24/L23 · 長梯 H89/L90)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                藍短梯 EMA(H,24)/EMA(L,23) 追蹤波段節奏，黃長梯 EMA(H,89)/EMA(L,90) 界定中長線大趨勢支撐壓力
              </p>
            </div>
            {nx && (
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${actionBadge(
                  nx.action
                )}`}
              >
                {nx.actionZh}
              </span>
            )}
          </div>
          {nx ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-sky-500/25 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-sky-300">藍梯上軌 A · EMA(H,24)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(nx.a)}</div>
                </div>
                <div className="bg-slate-950/70 border border-sky-500/25 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-sky-300">藍梯下軌 B · EMA(L,23)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(nx.b)}</div>
                </div>
                <div className="bg-slate-950/70 border border-yellow-500/25 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-yellow-300">黃梯上軌 A1 · EMA(H,89)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(nx.a1)}</div>
                </div>
                <div className="bg-slate-950/70 border border-yellow-500/25 rounded-lg p-2">
                  <div className="text-[10px] font-sans text-yellow-300">黃梯下軌 B1 · EMA(L,90)</div>
                  <div className="text-white font-semibold mt-0.5">{formatRawNumber(nx.b1)}</div>
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-slate-100 font-medium">{nx.positionZh}</div>
                  <div className="text-[11px] text-slate-400">{nx.arrangementZh}</div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded border font-medium ${
                      nx.blueAboveYellow
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {nx.blueAboveYellow ? '藍梯在黃梯上方' : '藍梯在黃梯下方'}
                  </span>
                  {!nx.warmedUp && (
                    <span className="text-yellow-300/90">（目前不足 90 根，建議切至 6月／1年 日線）</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">K 線資料不足計算 NX 黃藍梯子</div>
          )}
        </div>
      </div>

      {/* Dedicated TD Sequential (神奇九轉) & Bollinger Bands (布林帶) Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* TD Sequential Card */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-fuchsia-400" />
                神奇九轉 (TD Sequential · moomoo 規則)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                歷史僅留完整 1–9 結構；當前進行中達第 6 轉起於圖表預告顯示，未達 6 轉自動隱藏
              </p>
            </div>
            {td && (
              <span
                className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${
                  td.currentCount === 9
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200'
                    : td.currentType === 'up'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : td.currentType === 'down'
                        ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {td.shortTagZh}
              </span>
            )}
          </div>

          {td ? (
            <>
              <div className="grid grid-cols-9 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                  const filled = td.currentType !== 'none' && n <= td.currentCount;
                  const isCurrent = td.currentType !== 'none' && n === td.currentCount;
                  const bgClass = !filled
                    ? n >= 6
                      ? 'bg-slate-950 border-slate-700/90 text-slate-500'
                      : 'bg-slate-950 border-slate-800 text-slate-600'
                    : n === 9
                      ? 'bg-fuchsia-500/35 border-fuchsia-400 text-fuchsia-100 font-extrabold'
                      : td.currentType === 'up'
                        ? 'bg-rose-500/25 border-rose-500/50 text-rose-200 font-bold'
                        : 'bg-teal-500/25 border-teal-500/50 text-teal-200 font-bold';
                  return (
                    <div
                      key={n}
                      className={`text-center py-1.5 rounded-md border font-mono text-xs ${bgClass} ${
                        isCurrent ? 'ring-1 ring-amber-400' : ''
                      }`}
                    >
                      {n}
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 text-xs space-y-1.5">
                <div className="text-slate-200 font-medium">{td.statusZh}</div>
                <div className="text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    區間完整九轉：
                    <strong className="font-mono text-fuchsia-300 ml-1">
                      {td.completedCount ?? 0} 次
                    </strong>
                  </span>
                  {td.lastNine ? (
                    <span className="font-mono text-slate-200">
                      最近：
                      <strong className="text-fuchsia-300">{td.lastNine.labelZh}</strong>（
                      {formatCandleTime(td.lastNine.time)} · 收 {formatRawNumber(td.lastNine.close)}）
                    </span>
                  ) : (
                    <span className="text-slate-500">近期尚無完整 9 轉</span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-4">K 線資料不足以計算神奇九轉</div>
          )}
        </div>

        {/* Bollinger Bands Card */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Waves className="w-4 h-4 text-violet-400" />
                布林帶 / 布林通道 (Bollinger Bands 20, 2)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                20 日移動平均線搭配 ±2 倍標準差，判斷超買超賣位階與帶寬壓縮變盤
              </p>
            </div>
            {boll && (
              <span
                className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${
                  boll.isSqueeze
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-violet-500/15 border-violet-500/40 text-violet-200'
                }`}
              >
                %B {(boll.percentB * 100).toFixed(1)}%
              </span>
            )}
          </div>

          {boll ? (
            <>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] font-sans text-violet-300">布林上軌 (+2σ)</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {formatRawNumber(boll.upper)}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] font-sans text-amber-300">中軌 (MA20)</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {formatRawNumber(boll.middle)}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[11px] font-sans text-violet-300">布林下軌 (-2σ)</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {formatRawNumber(boll.lower)}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>下軌 0%</span>
                  <span>中軌 50%</span>
                  <span>上軌 100%</span>
                </div>
                <div className="relative h-2.5 rounded-full bg-gradient-to-r from-emerald-500/40 via-amber-500/35 to-rose-500/40 border border-slate-700">
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-violet-400 shadow"
                    style={{ left: `${pctBClamped}%` }}
                  />
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 font-medium">{boll.positionZh}</span>
                  <span className="font-mono text-slate-400">帶寬：{boll.bandwidth.toFixed(2)}%</span>
                </div>
                <div className="text-[11px] text-amber-300/90">{boll.squeezeNoteZh}</div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-4">K 線資料不足 20 根，尚無法計算布林通道</div>
          )}
        </div>
      </div>

      {/* Moving Averages & Oscillators side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-100">移動平均線 (MA5 – MA200)</h4>
            <span className="text-xs text-slate-400">{movingAveragesSummary.labelZh}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">週期</th>
                  <th className="text-right px-3 py-2 font-medium">簡單均線 (SMA)</th>
                  <th className="text-right px-4 py-2 font-medium">指數均線 (EMA)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {movingAverages.map((row) => (
                  <tr key={row.period} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-200">
                      {row.labelZh}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <span className="text-slate-200 mr-2">{formatRawNumber(row.smaValue)}</span>
                      <span className={`font-semibold ${actionColor(row.smaAction)}`}>
                        {row.smaActionZh}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      <span className="text-slate-200 mr-2">{formatRawNumber(row.emaValue)}</span>
                      <span className={`font-semibold ${actionColor(row.emaAction)}`}>
                        {row.emaActionZh}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-100">趨勢飄帶與技術指標總表</h4>
            <span className="text-xs text-slate-400">{oscillatorsSummary.labelZh}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">指標名稱</th>
                  <th className="text-right px-3 py-2 font-medium">數值</th>
                  <th className="text-right px-4 py-2 font-medium">操作訊號</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {oscillators.map((row) => (
                  <tr key={row.nameZh} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-slate-200">{row.nameZh}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {formatRawNumber(row.value)}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-semibold ${actionColor(row.action)}`}>
                      {row.actionZh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Pivot Points */}
      {pivots && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800">
            <h4 className="text-sm font-semibold text-slate-100">支撐與壓力樞軸點 (Pivot Points)</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">演算法</th>
                  <th className="text-right px-3 py-2 font-medium">S3</th>
                  <th className="text-right px-3 py-2 font-medium">S2</th>
                  <th className="text-right px-3 py-2 font-medium">S1</th>
                  <th className="text-right px-3 py-2 font-semibold text-amber-300">樞軸點</th>
                  <th className="text-right px-3 py-2 font-medium">R1</th>
                  <th className="text-right px-3 py-2 font-medium">R2</th>
                  <th className="text-right px-4 py-2 font-medium">R3</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {[pivots.classic, pivots.fibonacci, pivots.camarilla].map((p) => (
                  <tr key={p.nameZh} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-sans text-slate-200">{p.nameZh}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{formatRawNumber(p.s3)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{formatRawNumber(p.s2)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{formatRawNumber(p.s1)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-amber-300">
                      {formatRawNumber(p.pivot)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{formatRawNumber(p.r1)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{formatRawNumber(p.r2)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-300">{formatRawNumber(p.r3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
