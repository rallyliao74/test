import React, { useEffect, useState } from 'react';
import { Radio, Zap } from 'lucide-react';
import type { IntradayPulseResponse } from '../types';
import { formatRawNumber, formatSigned, getMoveTextClass } from '../lib/format';

interface IntradayPulseBarProps {
  redUp: boolean;
  onSelectSymbol: (symbol: string) => void;
}

export const IntradayPulseBar: React.FC<IntradayPulseBarProps> = ({
  redUp,
  onSelectSymbol,
}) => {
  const [pulse, setPulse] = useState<IntradayPulseResponse | null>(null);

  const loadPulse = async () => {
    try {
      const res = await fetch('/api/intraday/pulse');
      if (!res.ok) return;
      const json: IntradayPulseResponse = await res.json();
      setPulse(json);
    } catch {
      // 忽略單次輪詢失敗
    }
  };

  useEffect(() => {
    loadPulse();
    const timer = setInterval(loadPulse, 15000);
    return () => clearInterval(timer);
  }, []);

  if (!pulse) return null;

  const { tw, us } = pulse.sessions;

  const renderSessionBadge = (s: typeof tw) => {
    const isOpen = s.state === 'OPEN';
    const isExt = s.state === 'PRE_MARKET' || s.state === 'POST_MARKET';
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
          isOpen
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : isExt
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-slate-900 border-slate-700 text-slate-400'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isOpen
              ? 'bg-emerald-400 animate-pulse'
              : isExt
                ? 'bg-amber-400 animate-pulse'
                : 'bg-slate-500'
          }`}
        />
        <span>{s.labelZh}</span>
        <span className="font-mono text-[10px] opacity-80">
          {s.localTime} {s.tzLabelZh}
        </span>
      </span>
    );
  };

  return (
    <div className="bg-slate-950/90 border-b border-slate-800/80">
      <div className="max-w-[1440px] mx-auto px-4 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2.5">
        {/* 台美股即時開盤狀態燈號 */}
        <div className="flex items-center gap-1.5 shrink-0">
          {renderSessionBadge(tw)}
          {renderSessionBadge(us)}
        </div>

        {/* 盤中即時異動快訊橫向條 */}
        {pulse.alerts.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto flex-1 py-0.5 no-scrollbar">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 whitespace-nowrap shrink-0">
              <Zap className="w-3.5 h-3.5" />
              盤中即時雷達
            </span>
            {pulse.alerts.map((al) => (
              <button
                key={al.symbol}
                onClick={() => onSelectSymbol(al.symbol)}
                title={`點擊查看 ${al.nameZh} (${al.code}) 即時五檔與 K 線｜撮合 ${al.tradeTime}｜委買比 ${al.bidRatioPct}%`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-[11px] whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-bold">
                  {al.badgeZh}
                </span>
                <span className="font-semibold text-slate-100">{al.nameZh}</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {formatRawNumber(al.price)}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${getMoveTextClass(
                    al.changePercent,
                    redUp
                  )}`}
                >
                  {formatSigned(al.changePercent)}%
                </span>
                {al.totalLots > 0 && (
                  <span className="text-[10px] text-slate-500 font-mono">
                    {al.totalLots.toLocaleString()}張
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="hidden xl:flex items-center gap-1 text-[10px] text-slate-500 shrink-0">
          <Radio className="w-3 h-3 text-emerald-400" />
          15s 自動更新
        </div>
      </div>
    </div>
  );
};
