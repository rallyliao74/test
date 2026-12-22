import React, { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, CrosshairMode, type IChartApi } from 'lightweight-charts';
import type { CandlePoint } from '../types';

interface CandleChartProps {
  candles: CandlePoint[];
  redUp: boolean;
  tvSymbol?: string;
  rangeKey: string;
  onRangeChange: (next: string) => void;
  loading?: boolean;
}

const RANGES = [
  { key: '1m', label: '1月' },
  { key: '3m', label: '3月' },
  { key: '6m', label: '6月' },
  { key: '1y', label: '1年' },
  { key: '2y', label: '2年週線' },
];

function computeSmaPoints(candles: CandlePoint[], period: number) {
  const result: { time: string; value: number }[] = [];
  if (candles.length < period) return result;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: Number((sum / period).toFixed(2)),
      });
    }
  }
  return result;
}

export const CandleChart: React.FC<CandleChartProps> = ({
  candles,
  redUp,
  tvSymbol,
  rangeKey,
  onRangeChange,
  loading,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [showMA, setShowMA] = useState(true);
  const [mode, setMode] = useState<'native' | 'tv'>('native');

  useEffect(() => {
    if (mode !== 'native' || !containerRef.current || candles.length === 0) return;

    const el = containerRef.current;
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b1120' },
        textColor: '#94a3b8',
        fontFamily: '"JetBrains Mono", "Noto Sans TC", sans-serif',
      },
      grid: {
        vertLines: { color: '#1e293b' },
        horzLines: { color: '#1e293b' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#334155' },
      timeScale: { borderColor: '#334155', timeVisible: false },
      width: el.clientWidth,
      height: 360,
    });
    chartRef.current = chart;

    const upColor = redUp ? '#ef4444' : '#10b981';
    const downColor = redUp ? '#10b981' : '#ef4444';

    const candleSeries = chart.addCandlestickSeries({
      upColor,
      downColor,
      borderVisible: false,
      wickUpColor: upColor,
      wickDownColor: downColor,
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color:
          c.close >= c.open
            ? redUp
              ? 'rgba(239, 68, 68, 0.28)'
              : 'rgba(16, 185, 129, 0.28)'
            : redUp
              ? 'rgba(16, 185, 129, 0.28)'
              : 'rgba(239, 68, 68, 0.28)',
      }))
    );

    if (showMA) {
      const ma20 = chart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1.5 as any,
        priceLineVisible: false,
        title: 'MA20',
      });
      ma20.setData(computeSmaPoints(candles, 20));

      const ma60 = chart.addLineSeries({
        color: '#38bdf8',
        lineWidth: 1.5 as any,
        priceLineVisible: false,
        title: 'MA60',
      });
      ma60.setData(computeSmaPoints(candles, 60));
    }

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver((entries) => {
      if (entries[0] && chartRef.current) {
        chartRef.current.applyOptions({ width: entries[0].contentRect.width });
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, redUp, showMA, mode]);

  const tvIframeSrc = tvSymbol
    ? `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent(
        tvSymbol
      )}&interval=D&hidesidetoolbar=0&symboledit=0&saveimage=0&toolbarbg=0f172a&studies=[]&theme=dark&style=1&timezone=Asia%2FTaipei&locale=zh_TW`
    : '';

  return (
    <div className="bg-slate-950/80 border border-slate-800 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-1.5">
          {mode === 'native' &&
            RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => onRangeChange(r.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  rangeKey === r.key
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          {mode === 'native' && (
            <button
              onClick={() => setShowMA((v) => !v)}
              className={`ml-2 px-2.5 py-1 text-xs rounded-md border transition-colors ${
                showMA
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              均線 (MA20 / MA60)
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
          <button
            onClick={() => setMode('native')}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
              mode === 'native'
                ? 'bg-slate-800 text-white font-medium'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            標準 K 線圖
          </button>
          {tvSymbol && (
            <button
              onClick={() => setMode('tv')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                mode === 'tv'
                  ? 'bg-slate-800 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              進階畫線圖
            </button>
          )}
        </div>
      </div>

      {mode === 'native' ? (
        <div className="relative">
          {loading && (
            <div className="absolute inset-0 z-10 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center text-xs text-slate-300">
              載入 K 線資料中…
            </div>
          )}
          <div ref={containerRef} className="w-full h-[360px]" />
          {showMA && (
            <div className="px-4 py-1.5 border-t border-slate-800/80 flex items-center gap-4 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-amber-500 inline-block" /> MA20 月線
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> MA60 季線
              </span>
              <span className="ml-auto text-slate-500">滾輪可縮放、拖曳可檢視歷史區間</span>
            </div>
          )}
        </div>
      ) : (
        <div className="w-full h-[420px] bg-slate-950">
          <iframe
            title="進階技術畫線圖"
            src={tvIframeSrc}
            className="w-full h-full border-0"
            allowFullScreen
          />
        </div>
      )}
    </div>
  );
};
