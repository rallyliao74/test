import React, { useEffect, useRef, useState } from 'react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import type { BollingerPoint, CandlePoint, TdSequentialPoint } from '../types';

interface CandleChartProps {
  candles: CandlePoint[];
  bollingerSeries?: BollingerPoint[];
  tdSequentialSeries?: TdSequentialPoint[];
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
  bollingerSeries = [],
  tdSequentialSeries = [],
  redUp,
  tvSymbol,
  rangeKey,
  onRangeChange,
  loading,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [showBollinger, setShowBollinger] = useState(true);
  const [showTd9, setShowTd9] = useState(true);
  const [tdOnlyHighCount, setTdOnlyHighCount] = useState(false);
  const [showMA60, setShowMA60] = useState(false);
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
      height: 390,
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

    // 神奇九轉 (TD Sequential) 標記疊加於 K 棒上方／下方
    if (showTd9 && tdSequentialSeries.length > 0) {
      const candleTimes = new Set(candles.map((c) => c.time));
      const markers: SeriesMarker<Time>[] = tdSequentialSeries
        .filter((pt) => candleTimes.has(pt.time) && (!tdOnlyHighCount || pt.count >= 7))
        .map((pt) => {
          const isUp = pt.type === 'up';
          const isNine = pt.count === 9;
          const isHigh = pt.count >= 7;
          const color = isUp
            ? isNine
              ? '#fb7185'
              : isHigh
                ? '#fda4af'
                : '#f43f5e'
            : isNine
              ? '#34d399'
              : isHigh
                ? '#6ee7b7'
                : '#10b981';

          return {
            time: pt.time as Time,
            position: isUp ? 'aboveBar' : 'belowBar',
            color,
            shape: isNine ? (isUp ? 'arrowDown' : 'arrowUp') : 'circle',
            size: isNine ? 1.2 : 0.4,
            text: isNine ? (isUp ? '高9' : '低9') : String(pt.count),
          };
        });
      candleSeries.setMarkers(markers);
    }

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color:
          c.close >= c.open
            ? redUp
              ? 'rgba(239, 68, 68, 0.24)'
              : 'rgba(16, 185, 129, 0.24)'
            : redUp
              ? 'rgba(16, 185, 129, 0.24)'
              : 'rgba(239, 68, 68, 0.24)',
      }))
    );

    // 布林帶 (Bollinger Bands 20, 2)
    if (showBollinger && bollingerSeries.length > 0) {
      const upperLine = chart.addLineSeries({
        color: '#a78bfa',
        lineWidth: 1.5 as any,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: true,
        title: '布林上軌',
      });
      upperLine.setData(bollingerSeries.map((b) => ({ time: b.time, value: b.upper })));

      const middleLine = chart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1.5 as any,
        priceLineVisible: false,
        lastValueVisible: true,
        title: '布林中軌(MA20)',
      });
      middleLine.setData(bollingerSeries.map((b) => ({ time: b.time, value: b.middle })));

      const lowerLine = chart.addLineSeries({
        color: '#a78bfa',
        lineWidth: 1.5 as any,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: true,
        title: '布林下軌',
      });
      lowerLine.setData(bollingerSeries.map((b) => ({ time: b.time, value: b.lower })));
    }

    if (showMA60) {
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
  }, [candles, bollingerSeries, tdSequentialSeries, redUp, showBollinger, showTd9, tdOnlyHighCount, showMA60, mode]);

  const tvIframeSrc = tvSymbol
    ? `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent(
        tvSymbol
      )}&interval=D&hidesidetoolbar=0&symboledit=0&saveimage=0&toolbarbg=0f172a&studies=%5B%22BB%40tv-basicstudies%22%5D&theme=dark&style=1&timezone=Asia%2FTaipei&locale=zh_TW`
    : '';

  return (
    <div className="bg-slate-950/80 border border-slate-800 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-1.5">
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
            <>
              <span className="w-px h-4 bg-slate-700 mx-1 hidden sm:inline-block" />
              <button
                onClick={() => setShowBollinger((v) => !v)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  showBollinger
                    ? 'border-violet-400/60 bg-violet-500/20 text-violet-200 font-semibold'
                    : 'border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                布林帶 (20,2)
              </button>
              <button
                onClick={() => setShowTd9((v) => !v)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  showTd9
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200 font-semibold'
                    : 'border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                神奇九轉
              </button>
              {showTd9 && (
                <button
                  onClick={() => setTdOnlyHighCount((v) => !v)}
                  className="px-2 py-1 text-[11px] rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
                  title="切換顯示 1-9 全序列或僅 7-9 轉折區"
                >
                  {tdOnlyHighCount ? '僅 7-9 轉' : '全 1-9 轉'}
                </button>
              )}
              <button
                onClick={() => setShowMA60((v) => !v)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  showMA60
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                    : 'border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                季線 MA60
              </button>
            </>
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
              載入 K 線與指標資料中…
            </div>
          )}
          <div ref={containerRef} className="w-full h-[390px]" />
          <div className="px-4 py-1.5 border-t border-slate-800/80 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            {showBollinger && (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-violet-400 inline-block" /> 布林上下軌 (±2σ)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-amber-500 inline-block" /> 中軌 MA20
                </span>
              </>
            )}
            {showTd9 && (
              <>
                <span className="flex items-center gap-1.5 text-rose-300">
                  ▼ 上方 1–高9：上漲序列（高9留意轉折）
                </span>
                <span className="flex items-center gap-1.5 text-emerald-300">
                  ▲ 下方 1–低9：下跌序列（低9留意反彈）
                </span>
              </>
            )}
            {showMA60 && (
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> MA60 季線
              </span>
            )}
          </div>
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
