import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type LogicalRange,
  type Time,
} from 'lightweight-charts';
import { BandCloudSeries } from '../lib/bandCloudSeries';
import { loadChartPreferences, saveChartPreferences } from '../lib/chartPrefs';
import { TdMarkersSeries } from '../lib/tdMarkersSeries';
import type { CandlePoint, TechnicalSummary } from '../types';

interface CandleChartProps {
  candles: CandlePoint[];
  technical: TechnicalSummary;
  redUp: boolean;
  tvSymbol?: string;
  rangeKey: string;
  onRangeChange: (next: string) => void;
  loading?: boolean;
  intradayNoteZh?: string;
}

const INTRADAY_RANGES = [
  { key: '30s', label: '30秒' },
  { key: '1min', label: '1分' },
  { key: '2min', label: '2分' },
  { key: '3min', label: '3分' },
  { key: '5m', label: '5分' },
  { key: '10m', label: '10分' },
  { key: '15m', label: '15分' },
  { key: '30m', label: '30分' },
  { key: '1h', label: '1時' },
];

const DAILY_RANGES = [
  { key: '1m', label: '1月' },
  { key: '3m', label: '3月' },
  { key: '6m', label: '6月' },
  { key: '1y', label: '1年' },
  { key: '3y', label: '3年' },
  { key: '2y', label: '週線' },
];

const MA_CONFIGS = [
  { period: 10, label: 'MA10', color: '#fde047' },
  { period: 20, label: 'MA20', color: '#f59e0b' },
  { period: 30, label: 'MA30', color: '#f472b6' },
  { period: 60, label: 'MA60', color: '#38bdf8' },
  { period: 120, label: 'MA120', color: '#34d399' },
] as const;

function computeSmaPoints(candles: CandlePoint[], period: number) {
  const result: { time: Time; value: number }[] = [];
  if (candles.length < period) return result;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      result.push({
        time: candles[i].time as Time,
        value: Number((sum / period).toFixed(2)),
      });
    }
  }
  return result;
}

export const CandleChart: React.FC<CandleChartProps> = ({
  candles,
  technical,
  redUp,
  tvSymbol,
  rangeKey,
  onRangeChange,
  loading,
  intradayNoteZh,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const savedRangeRef = useRef<{ rangeKey: string; count: number; logical: LogicalRange } | null>(
    null
  );

  const initialPrefs = useMemo(() => loadChartPreferences(), []);

  // User-selectable overlays (auto-persisted across stocks & page reloads)
  const [showIchimoku, setShowIchimoku] = useState(initialPrefs.showIchimoku);
  const [showEmaRibbon, setShowEmaRibbon] = useState(initialPrefs.showEmaRibbon);
  const [showVegas, setShowVegas] = useState(initialPrefs.showVegas);
  const [showSupertrend, setShowSupertrend] = useState(initialPrefs.showSupertrend);
  const [showNxRibbon, setShowNxRibbon] = useState(initialPrefs.showNxRibbon);
  const [showBollinger, setShowBollinger] = useState(initialPrefs.showBollinger);
  const [showTd9, setShowTd9] = useState(initialPrefs.showTd9);
  const [tdDisplayMode, setTdDisplayMode] = useState<'moomoo' | 'all'>(initialPrefs.tdDisplayMode);
  const [selectedMAs, setSelectedMAs] = useState<Record<number, boolean>>(initialPrefs.selectedMAs);
  const [mode, setMode] = useState<'native' | 'tv'>(initialPrefs.chartMode);

  // moomoo 風格：飄帶與均線選單平時收合隱藏，要調整時點「指標」再展開
  const [indicatorMenuOpen, setIndicatorMenuOpen] = useState(false);

  // 任何指標或均線開關變動即刻寫入 localStorage，換股無需重新設定
  useEffect(() => {
    saveChartPreferences({
      showIchimoku,
      showEmaRibbon,
      showVegas,
      showSupertrend,
      showNxRibbon,
      showBollinger,
      showTd9,
      tdDisplayMode,
      selectedMAs,
      chartMode: mode,
    });
  }, [
    showIchimoku,
    showEmaRibbon,
    showVegas,
    showSupertrend,
    showNxRibbon,
    showBollinger,
    showTd9,
    tdDisplayMode,
    selectedMAs,
    mode,
  ]);

  const toggleMA = (period: number) => {
    setSelectedMAs((prev) => ({ ...prev, [period]: !prev[period] }));
  };

  const handleClearAllIndicators = () => {
    setShowIchimoku(false);
    setShowEmaRibbon(false);
    setShowVegas(false);
    setShowSupertrend(false);
    setShowNxRibbon(false);
    setShowBollinger(false);
    setShowTd9(false);
    setSelectedMAs({ 10: false, 20: false, 30: false, 60: false, 120: false });
  };

  const isIntraday = typeof candles[0]?.time === 'number';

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
      rightPriceScale: {
        borderColor: '#334155',
        scaleMargins: { top: 0.1, bottom: 0.18 },
      },
      timeScale: {
        borderColor: '#334155',
        timeVisible: isIntraday,
        secondsVisible: rangeKey === '30s',
        rightOffset: showIchimoku ? 8 : 4,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
      },
      kineticScroll: {
        touch: true,
        mouse: false,
      },
      width: el.clientWidth,
      height: 430,
    });
    chartRef.current = chart;

    // 1. Background translucent clouds / tunnels FIRST (drawn behind candlesticks)

    // (A) 一目均衡表 雲帶 (Ichimoku Kumo - extends 26 bars right into the future)
    const ichimoku = technical.ichimoku;
    if (showIchimoku && ichimoku && ichimoku.cloud.length > 0) {
      const kumoSeries = chart.addCustomSeries(new BandCloudSeries(), {
        positiveFill: 'rgba(16, 185, 129, 0.22)',
        negativeFill: 'rgba(244, 63, 94, 0.22)',
        positiveStroke: 'rgba(52, 211, 153, 0.72)',
        negativeStroke: 'rgba(251, 113, 133, 0.72)',
        strokeWidth: 1.1,
        dashed: false,
        breakOnFlip: false,
        strokeMode: 'both',
      });
      kumoSeries.setData(
        ichimoku.cloud.map((c) => ({
          time: c.time as Time,
          upper: c.spanA,
          lower: c.spanB,
          dir: c.spanA >= c.spanB ? 1 : -1,
        }))
      );

      if (ichimoku.tenkan.length > 0) {
        const tenkanLine = chart.addLineSeries({
          color: '#38bdf8',
          lineWidth: 1.3 as any,
          priceLineVisible: false,
          lastValueVisible: false,
          title: '轉換線(9)',
        });
        tenkanLine.setData(ichimoku.tenkan.map((p) => ({ time: p.time as Time, value: p.value })));
      }
      if (ichimoku.kijun.length > 0) {
        const kijunLine = chart.addLineSeries({
          color: '#fb923c',
          lineWidth: 1.4 as any,
          priceLineVisible: false,
          lastValueVisible: false,
          title: '基準線(26)',
        });
        kijunLine.setData(ichimoku.kijun.map((p) => ({ time: p.time as Time, value: p.value })));
      }
    }

    // (B) 布林通道 (Bollinger Bands 20, 2) with translucent violet fill
    const bollingerSeries = technical.bollinger?.series || [];
    if (showBollinger && bollingerSeries.length > 0) {
      const bbBand = chart.addCustomSeries(new BandCloudSeries(), {
        positiveFill: 'rgba(139, 92, 246, 0.14)',
        negativeFill: 'rgba(139, 92, 246, 0.14)',
        positiveStroke: 'rgba(167, 139, 250, 0.85)',
        negativeStroke: 'rgba(167, 139, 250, 0.85)',
        strokeWidth: 1.2,
        dashed: true,
        breakOnFlip: false,
        strokeMode: 'both',
      });
      bbBand.setData(
        bollingerSeries.map((b) => ({
          time: b.time as Time,
          upper: b.upper,
          lower: b.lower,
          dir: 1,
        }))
      );

      const middleLine = chart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1.3 as any,
        priceLineVisible: false,
        lastValueVisible: false,
        title: '布林中軌',
      });
      middleLine.setData(bollingerSeries.map((b) => ({ time: b.time as Time, value: b.middle })));
    }

    // (C) Vegas 維加斯隧道 (EMA 144/169 主隧道 + EMA 576/676 長隧道 + EMA 12 過濾線)
    const vegas = technical.vegasTunnel;
    if (showVegas && vegas) {
      if (vegas.tunnel1.length > 0) {
        const t1Series = chart.addCustomSeries(new BandCloudSeries(), {
          positiveFill: 'rgba(6, 182, 212, 0.24)',
          negativeFill: 'rgba(249, 115, 22, 0.24)',
          positiveStroke: 'rgba(34, 211, 238, 0.9)',
          negativeStroke: 'rgba(251, 146, 60, 0.9)',
          strokeWidth: 1.3,
          dashed: false,
          breakOnFlip: false,
          strokeMode: 'both',
        });
        t1Series.setData(
          vegas.tunnel1.map((t) => ({
            time: t.time as Time,
            upper: t.ema144,
            lower: t.ema169,
            dir: t.ema144 >= t.ema169 ? 1 : -1,
          }))
        );
      }

      if (vegas.tunnel2.length > 0) {
        const t2Series = chart.addCustomSeries(new BandCloudSeries(), {
          positiveFill: 'rgba(168, 85, 247, 0.22)',
          negativeFill: 'rgba(236, 72, 153, 0.22)',
          positiveStroke: 'rgba(192, 132, 252, 0.85)',
          negativeStroke: 'rgba(244, 114, 182, 0.85)',
          strokeWidth: 1.2,
          dashed: true,
          breakOnFlip: false,
          strokeMode: 'both',
        });
        t2Series.setData(
          vegas.tunnel2.map((t) => ({
            time: t.time as Time,
            upper: t.ema576,
            lower: t.ema676,
            dir: t.ema576 >= t.ema676 ? 1 : -1,
          }))
        );
      }

      if (vegas.ema12.length > 0) {
        const filterLine = chart.addLineSeries({
          color: '#fef08a',
          lineWidth: 1.1 as any,
          priceLineVisible: false,
          lastValueVisible: false,
          title: 'EMA12過濾',
        });
        filterLine.setData(vegas.ema12.map((p) => ({ time: p.time as Time, value: p.value })));
      }
    }

    // (D) 超級趨勢 (Supertrend 10, 3) single-sided shaded band & stop line
    const stSeriesData = technical.supertrend?.series || [];
    if (showSupertrend && stSeriesData.length > 0) {
      const stCustom = chart.addCustomSeries(new BandCloudSeries(), {
        positiveFill: 'rgba(16, 185, 129, 0.16)',
        negativeFill: 'rgba(244, 63, 94, 0.16)',
        positiveStroke: '#10b981',
        negativeStroke: '#f43f5e',
        strokeWidth: 2,
        dashed: false,
        breakOnFlip: true,
        strokeMode: 'lowerOnly',
      });
      stCustom.setData(
        stSeriesData.map((pt) => ({
          time: pt.time as Time,
          upper: pt.close,
          lower: pt.value,
          dir: pt.direction,
        }))
      );
    }

    // (E) EMA 均線彩虹飄帶 (10-line gradient ribbon)
    const ribbonLines = technical.emaRibbon?.lines || [];
    if (showEmaRibbon && ribbonLines.length > 0) {
      for (const line of ribbonLines) {
        const s = chart.addLineSeries({
          color: line.color,
          lineWidth: 1.15 as any,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(line.points.map((p) => ({ time: p.time as Time, value: p.value })));
      }
    }

    // (F) NX 黃藍梯子／飄帶 (黃長梯 A1=EMA(H,89)/B1=EMA(L,90) + 藍短梯 A=EMA(H,24)/B=EMA(L,23))
    const nxSeriesData = technical.nxRibbon?.series || [];
    if (showNxRibbon && nxSeriesData.length > 0) {
      // 1. 黃色長週期飄帶 (先繪製在底層，對應 STICKLINE(A1>B1,A1,B1,0.5,0),COLORYELLOW)
      const nxLongBand = chart.addCustomSeries(new BandCloudSeries(), {
        positiveFill: 'rgba(250, 204, 21, 0.14)',
        negativeFill: 'rgba(0, 0, 0, 0)',
        positiveStroke: 'rgba(250, 204, 21, 0.92)',
        negativeStroke: 'rgba(250, 204, 21, 0.7)',
        strokeWidth: 1.1,
        dashed: false,
        breakOnFlip: false,
        strokeMode: 'both',
        fillStyle: 'ladder',
        ladderColor: 'rgba(250, 204, 21, 0.42)',
      });
      nxLongBand.setData(
        nxSeriesData.map((pt) => ({
          time: pt.time as Time,
          upper: pt.a1,
          lower: pt.b1,
          dir: pt.a1 > pt.b1 ? 1 : -1,
        }))
      );

      // 2. 藍色短週期梯子 (疊在黃梯上層、K線下層，對應 STICKLINE(A>B,A,B,0.5,0),COLORFF9900 -> RGB #0099FF)
      const nxShortBand = chart.addCustomSeries(new BandCloudSeries(), {
        positiveFill: 'rgba(0, 153, 255, 0.16)',
        negativeFill: 'rgba(0, 0, 0, 0)',
        positiveStroke: 'rgba(56, 189, 248, 0.95)',
        negativeStroke: 'rgba(56, 189, 248, 0.72)',
        strokeWidth: 1.1,
        dashed: false,
        breakOnFlip: false,
        strokeMode: 'both',
        fillStyle: 'ladder',
        ladderColor: 'rgba(0, 153, 255, 0.48)',
      });
      nxShortBand.setData(
        nxSeriesData.map((pt) => ({
          time: pt.time as Time,
          upper: pt.a,
          lower: pt.b,
          dir: pt.a > pt.b ? 1 : -1,
        }))
      );
    }

    // 2. Main Candlesticks + TD Sequential Markers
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
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const tdSource =
      tdDisplayMode === 'all'
        ? technical.tdSequential?.rawSeries || technical.tdSequential?.series || []
        : technical.tdSequential?.series || [];

    if (showTd9 && tdSource.length > 0) {
      const candleByTime = new Map(candles.map((c) => [c.time, c]));
      const tdPoints = tdSource
        .filter((pt) => candleByTime.has(pt.time))
        .map((pt) => {
          const bar = candleByTime.get(pt.time)!;
          return {
            time: pt.time as Time,
            type: pt.type,
            count: pt.count,
            high: pt.high ?? bar.high,
            low: pt.low ?? bar.low,
          };
        });

      if (tdPoints.length > 0) {
        const tdSeries = chart.addCustomSeries(new TdMarkersSeries(), {
          upColor: '#fb7185',
          downColor: '#2dd4bf',
          nineColor: '#e879f9',
          nineBg: 'rgba(168, 85, 247, 0.28)',
        });
        tdSeries.setData(tdPoints);
      }
    }

    // 3. User-selected K-line Moving Averages (MA10 / 20 / 30 / 60 / 120)
    for (const cfg of MA_CONFIGS) {
      if (!selectedMAs[cfg.period]) continue;
      const pts = computeSmaPoints(candles, cfg.period);
      if (pts.length === 0) continue;
      const maLine = chart.addLineSeries({
        color: cfg.color,
        lineWidth: 1.5 as any,
        priceLineVisible: false,
        lastValueVisible: true,
        title: cfg.label,
      });
      maLine.setData(pts);
    }

    // 4. Volume Histogram
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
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

    const prevSaved = savedRangeRef.current;
    if (
      prevSaved &&
      prevSaved.rangeKey === rangeKey &&
      Math.abs(candles.length - prevSaved.count) <= 3
    ) {
      const delta = candles.length - prevSaved.count;
      chart.timeScale().setVisibleLogicalRange({
        from: prevSaved.logical.from + delta,
        to: prevSaved.logical.to + delta,
      });
    } else if (isIntraday && candles.length > 105) {
      chart.timeScale().setVisibleLogicalRange({
        from: candles.length - 95,
        to: candles.length + (showIchimoku ? 8 : 4),
      });
    } else {
      chart.timeScale().fitContent();
    }
    // 初始自動貼齊完成後解鎖價格軸 autoScale，讓使用者可直接上下＋左右自由移動 K 線
    const unlockPanRaf = requestAnimationFrame(() => {
      if (chartRef.current === chart) {
        chart.priceScale('right').applyOptions({ autoScale: false });
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      if (entries[0] && chartRef.current) {
        chartRef.current.applyOptions({ width: entries[0].contentRect.width });
      }
    });
    resizeObserver.observe(el);

    return () => {
      cancelAnimationFrame(unlockPanRaf);
      const currentLogical = chart.timeScale().getVisibleLogicalRange();
      if (currentLogical) {
        savedRangeRef.current = {
          rangeKey,
          count: candles.length,
          logical: currentLogical,
        };
      }
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [
    candles,
    technical,
    redUp,
    rangeKey,
    isIntraday,
    showIchimoku,
    showEmaRibbon,
    showVegas,
    showSupertrend,
    showNxRibbon,
    showBollinger,
    showTd9,
    tdDisplayMode,
    selectedMAs,
    mode,
  ]);

  const handleResetView = () => {
    const chart = chartRef.current;
    if (!chart) return;
    savedRangeRef.current = null;
    chart.priceScale('right').applyOptions({ autoScale: true });
    if (isIntraday && candles.length > 105) {
      chart.timeScale().setVisibleLogicalRange({
        from: candles.length - 95,
        to: candles.length + (showIchimoku ? 8 : 4),
      });
    } else {
      chart.timeScale().fitContent();
    }
    requestAnimationFrame(() => {
      if (chartRef.current === chart) {
        chart.priceScale('right').applyOptions({ autoScale: false });
      }
    });
  };

  const activeTags: { label: string; colorClass: string }[] = [];
  if (showNxRibbon) activeTags.push({ label: 'NX梯子', colorClass: 'text-sky-300' });
  if (showIchimoku) activeTags.push({ label: '雲帶', colorClass: 'text-emerald-300' });
  if (showEmaRibbon) activeTags.push({ label: '彩虹EMA', colorClass: 'text-orange-300' });
  if (showVegas) activeTags.push({ label: 'Vegas', colorClass: 'text-cyan-300' });
  if (showSupertrend) activeTags.push({ label: '超級趨勢', colorClass: 'text-teal-300' });
  if (showBollinger) activeTags.push({ label: '布林', colorClass: 'text-violet-300' });
  if (showTd9) activeTags.push({ label: '九轉', colorClass: 'text-fuchsia-300' });
  for (const cfg of MA_CONFIGS) {
    if (selectedMAs[cfg.period]) {
      activeTags.push({ label: cfg.label, colorClass: 'text-slate-200' });
    }
  }

  const tvIframeSrc = tvSymbol
    ? `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent(
        tvSymbol
      )}&interval=D&hidesidetoolbar=0&symboledit=0&saveimage=0&toolbarbg=0f172a&studies=%5B%22BB%40tv-basicstudies%22%5D&theme=dark&style=1&timezone=Asia%2FTaipei&locale=zh_TW`
    : '';

  const vegasInsufficient = showVegas && (!technical.vegasTunnel || technical.vegasTunnel.tunnel1.length === 0);
  const nxNeedsWarmup = showNxRibbon && candles.length > 0 && candles.length < 90;

  return (
    <div className="bg-slate-950/80 border border-slate-800 rounded-xl overflow-hidden">
      {/* Row 1: moomoo 風格橫向滑動週期列（分時 + 日週） */}
      {mode === 'native' && (
        <div className="px-3 py-2 border-b border-slate-800/90 bg-slate-900/80">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar whitespace-nowrap">
            {INTRADAY_RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => {
                  savedRangeRef.current = null;
                  onRangeChange(r.key);
                }}
                className={`shrink-0 px-2 py-1 text-xs font-medium rounded-md transition-colors ${
                  rangeKey === r.key
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-sky-200/85 hover:bg-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
            <span className="shrink-0 h-3.5 w-px bg-slate-700/80 mx-1" aria-hidden="true" />
            {DAILY_RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => {
                  savedRangeRef.current = null;
                  onRangeChange(r.key);
                }}
                className={`shrink-0 px-2 py-1 text-xs font-medium rounded-md transition-colors ${
                  rangeKey === r.key
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Row 2: 精簡單行控制列（moomoo 風格「指標」摺疊按鈕 + 已選指標摘要 + 重置視角 + 模式切換） */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-slate-950/85 text-xs">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {mode === 'native' && (
            <>
              <button
                onClick={() => setIndicatorMenuOpen((v) => !v)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium transition-colors ${
                  indicatorMenuOpen
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>指標 ({activeTags.length})</span>
                {indicatorMenuOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {rangeKey === '30s' && (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[11px] text-emerald-300 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  即時30s
                </span>
              )}

              {/* 收合時顯示極簡已啟用指標標籤，點一下即可展開選單 */}
              {!indicatorMenuOpen && activeTags.length > 0 && (
                <button
                  onClick={() => setIndicatorMenuOpen(true)}
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap text-[11px] text-slate-400 hover:text-slate-200"
                  title="點擊展開調整飄帶與均線"
                >
                  {activeTags.map((tag) => (
                    <span
                      key={tag.label}
                      className={`shrink-0 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono ${tag.colorClass}`}
                    >
                      {tag.label}
                    </span>
                  ))}
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {mode === 'native' && (
            <button
              onClick={handleResetView}
              className="px-2 py-1 text-[11px] rounded-md border border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
              title="重新置中 K 線與價格軸視角"
            >
              重置視角
            </button>
          )}
          <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
            <button
              onClick={() => setMode('native')}
              className={`px-2 py-1 text-[11px] rounded-md transition-colors ${
                mode === 'native'
                  ? 'bg-slate-800 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              自選K線
            </button>
            {tvSymbol && (
              <button
                onClick={() => setMode('tv')}
                className={`px-2 py-1 text-[11px] rounded-md transition-colors ${
                  mode === 'tv'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                進階圖
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Indicator Drawer (平時隱藏，點「指標」展開選擇) */}
      {mode === 'native' && indicatorMenuOpen && (
        <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/95 space-y-2.5 text-xs">
          {/* Clouds & Ribbons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">飄帶與通道：</span>
            <button
              onClick={() => setShowIchimoku((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showIchimoku
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              一目均衡表雲帶
            </button>
            <button
              onClick={() => setShowEmaRibbon((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showEmaRibbon
                  ? 'border-orange-400/60 bg-orange-500/20 text-orange-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              EMA 彩虹飄帶
            </button>
            <button
              onClick={() => setShowVegas((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showVegas
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              Vegas 隧道 (144/169)
            </button>
            <button
              onClick={() => setShowSupertrend((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showSupertrend
                  ? 'border-teal-400/60 bg-teal-500/20 text-teal-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              超級趨勢
            </button>
            <button
              onClick={() => setShowNxRibbon((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors ${
                showNxRibbon
                  ? 'border-sky-400/70 bg-gradient-to-r from-sky-500/20 to-yellow-500/20 text-sky-100 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
              title="藍短梯 EMA(H,24)/EMA(L,23) ＋ 黃長梯 EMA(H,89)/EMA(L,90)"
            >
              <span className="inline-flex items-center gap-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
              </span>
              NX 黃藍梯子
            </button>
            <button
              onClick={() => setShowBollinger((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showBollinger
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              布林通道 (20,2)
            </button>
            <button
              onClick={() => setShowTd9((v) => !v)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                showTd9
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200 font-semibold'
                  : 'border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              神奇九轉
            </button>
            {showTd9 && (
              <button
                onClick={() => setTdDisplayMode((m) => (m === 'moomoo' ? 'all' : 'moomoo'))}
                className="px-2 py-1 text-[11px] rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:border-fuchsia-400/50"
                title="moomoo 標準：歷史只留完整 1–9，進行中滿 6 才預告顯示；顯示全部：顯示所有 1–9 原始計數"
              >
                {tdDisplayMode === 'moomoo' ? '標準 (滿6預警/完整9)' : '顯示全部計數'}
              </button>
            )}
          </div>

          {/* K-line MAs: MA10 / MA20 / MA30 / MA60 / MA120 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">K 線均線：</span>
            {MA_CONFIGS.map((m) => {
              const active = Boolean(selectedMAs[m.period]);
              return (
                <button
                  key={m.period}
                  onClick={() => toggleMA(m.period)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors font-mono ${
                    active
                      ? 'bg-slate-800 border-slate-500 text-white font-semibold'
                      : 'border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-2.5 h-0.5 inline-block rounded-full"
                    style={{ backgroundColor: m.color }}
                  />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
            <span className="text-[11px] text-slate-500">
              設定已自動記憶，切換其他股票無需重選
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleClearAllIndicators}
                className="px-2.5 py-1 text-[11px] rounded-md border border-slate-700 text-slate-400 hover:text-white hover:border-slate-500"
              >
                全部關閉
              </button>
              <button
                onClick={() => setIndicatorMenuOpen(false)}
                className="px-3 py-1 text-[11px] font-semibold rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional warmup / 30s live notice banner */}
      {mode === 'native' && (vegasInsufficient || nxNeedsWarmup || intradayNoteZh) && (
        <div className="px-3 py-1.5 border-b border-slate-800/70 bg-slate-900/50 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {intradayNoteZh && <span className="text-emerald-300/90">{intradayNoteZh}</span>}
          {vegasInsufficient && (
            <button
              onClick={() => {
                savedRangeRef.current = null;
                onRangeChange('1y');
              }}
              className="text-cyan-300 hover:underline"
            >
              提示：Vegas 隧道需至少 169 根 K 棒，點此切至 1 年或 3 年
            </button>
          )}
          {!vegasInsufficient && nxNeedsWarmup && (
            <button
              onClick={() => {
                savedRangeRef.current = null;
                onRangeChange('1y');
              }}
              className="text-yellow-300 hover:underline"
            >
              提示：NX 黃長梯為 89/90 EMA，點此切至 6月／1年 獲得完整暖機
            </button>
          )}
        </div>
      )}

      {mode === 'native' ? (
        <div className="relative">
          {loading && (
            <div className="absolute inset-0 z-10 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center text-xs text-slate-300">
              載入 K 線與飄帶指標資料中…
            </div>
          )}
          <div ref={containerRef} className="kline-chart-surface w-full h-[430px]" />
          <div className="px-4 py-1.5 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span className="text-slate-500">
              K 線操作：單指上下左右移動 · 雙指放大縮小 · 上下頁面已鎖定防誤縮放
            </span>
            {showIchimoku && (
              <span className="text-emerald-300">
                一目均衡表：綠雲多頭／紅雲空頭（向右延伸 26 根）＋轉換線(藍)／基準線(橘)
              </span>
            )}
            {showEmaRibbon && (
              <span className="text-orange-300">EMA 彩虹飄帶：8→120 共 10 條漸層均線</span>
            )}
            {showVegas && (
              <span className="text-cyan-300">
                Vegas 隧道：EMA 144/169（青／橘帶）＋EMA 12 過濾線
              </span>
            )}
            {showSupertrend && (
              <span className="text-teal-300">
                超級趨勢 (10,3)：單邊綠帶多頭移動停利／紅帶空頭壓力
              </span>
            )}
            {showNxRibbon && (
              <span className="text-sky-300">
                NX 黃藍梯子：藍短梯 EMA(H24/L23) ＋{' '}
                <span className="text-yellow-300">黃長梯 EMA(H89/L90)</span>
              </span>
            )}
            {showBollinger && (
              <span className="text-violet-300">布林通道 (20,2)：紫帶 ±2σ＋琥珀中軌</span>
            )}
            {showTd9 && (
              <span className="text-fuchsia-300">
                神奇九轉（moomoo 規則）：上漲橘紅 1–8 ／ 下跌青綠 1–8 ／ 關鍵 9 亮紫標示
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full h-[450px] bg-slate-950">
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
