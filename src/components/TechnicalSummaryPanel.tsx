import React from 'react';
import type { TechnicalSummary } from '../types';
import { formatRawNumber, getRatingBadgeClass } from '../lib/format';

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
  const { overall, movingAveragesSummary, oscillatorsSummary, movingAverages, oscillators, pivots } =
    technical;

  const actionColor = (action: 'buy' | 'sell' | 'neutral') => {
    if (action === 'buy') return redUp ? 'text-rose-400' : 'text-emerald-400';
    if (action === 'sell') return redUp ? 'text-emerald-400' : 'text-rose-400';
    return 'text-amber-300';
  };

  return (
    <div className="space-y-5">
      {/* Summary Gauge Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-300">日線技術分析總評</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              綜合移動平均線（MA5–MA200）與 7 大常用技術指標即時演算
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
            <span className="text-slate-400">技術指標</span>
            <span className="font-semibold text-slate-200">
              {oscillatorsSummary.labelZh}（買 {oscillatorsSummary.buy} / 賣{' '}
              {oscillatorsSummary.sell}）
            </span>
          </div>
        </div>
      </div>

      {/* Moving Averages & Oscillators side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-100">移動平均線 (Moving Averages)</h4>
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
            <h4 className="text-sm font-semibold text-slate-100">技術指標 (Technical Indicators)</h4>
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
