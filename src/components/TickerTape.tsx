import React from 'react';
import type { InstrumentOverview } from '../types';
import { formatRawNumber, formatSigned, getMoveTextClass } from '../lib/format';

interface TickerTapeProps {
  instruments: InstrumentOverview[];
  redUp: boolean;
  onSelect: (symbol: string) => void;
}

const TAPE_SYMBOLS = [
  'TW:^TWII',
  'US:^GSPC',
  'US:^IXIC',
  'US:^SOX',
  'TW:2330',
  'US:NVDA',
  'US:TSM',
  'FX:USDTWD',
];

export const TickerTape: React.FC<TickerTapeProps> = ({ instruments, redUp, onSelect }) => {
  const bySymbol = new Map(instruments.map((i) => [i.symbol, i]));
  const items = TAPE_SYMBOLS.map((s) => bySymbol.get(s)).filter(Boolean) as InstrumentOverview[];

  if (items.length === 0) return null;

  return (
    <div className="bg-slate-900/95 border-b border-slate-800/90 overflow-x-auto">
      <div className="max-w-[1440px] mx-auto px-4 py-2 flex items-center gap-5 whitespace-nowrap">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
          台美核心指標
        </span>
        {items.map((item) => (
          <button
            key={item.symbol}
            onClick={() => onSelect(item.symbol)}
            className="flex items-center gap-2 text-xs hover:bg-slate-800/70 px-2 py-1 rounded transition-colors"
          >
            <span className="font-semibold text-slate-200">{item.nameZh}</span>
            <span className="font-mono tabular-nums text-slate-100">
              {formatRawNumber(item.quote.price)}
            </span>
            <span
              className={`font-mono tabular-nums font-medium ${getMoveTextClass(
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
  );
};
