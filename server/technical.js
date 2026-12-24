function round(val, digits = 2) {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

function calcSMA(closes, period) {
  if (closes.length < period) return null;
  let sum = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    sum += closes[i];
  }
  return sum / period;
}

function calcEMA(closes, period) {
  if (closes.length < period) return null;
  const k = 2 / (period + 1);
  let ema = calcSMA(closes.slice(0, period), period);
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcEMASeries(values, period) {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  const out = [];
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out.push(ema);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out.push(ema);
  }
  return out;
}

function calcAlignedEMASeries(candles, period) {
  const closes = candles.map((c) => c.close);
  if (closes.length < period) return [];
  const values = calcEMASeries(closes, period);
  const offset = period - 1;
  return values.map((v, idx) => ({
    time: candles[idx + offset].time,
    value: round(v),
  }));
}

function calcRSI(closes, period = 14) {
  if (closes.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function calcMACD(closes) {
  if (closes.length < 35) return null;
  const ema12 = calcEMASeries(closes, 12);
  const ema26 = calcEMASeries(closes, 26);
  const offset = ema12.length - ema26.length;
  const macdLine = ema26.map((val, idx) => ema12[idx + offset] - val);
  const signalLine = calcEMASeries(macdLine, 9);
  if (!signalLine.length) return null;
  const latestMacd = macdLine[macdLine.length - 1];
  const latestSignal = signalLine[signalLine.length - 1];
  return {
    macd: latestMacd,
    signal: latestSignal,
    histogram: latestMacd - latestSignal,
  };
}

function calcStoch(candles, period = 14) {
  if (candles.length < period) return null;
  const slice = candles.slice(-period);
  const highest = Math.max(...slice.map((c) => c.high));
  const lowest = Math.min(...slice.map((c) => c.low));
  const close = slice[slice.length - 1].close;
  if (highest === lowest) return 50;
  return ((close - lowest) / (highest - lowest)) * 100;
}

function calcWilliamsR(candles, period = 14) {
  if (candles.length < period) return null;
  const slice = candles.slice(-period);
  const highest = Math.max(...slice.map((c) => c.high));
  const lowest = Math.min(...slice.map((c) => c.low));
  const close = slice[slice.length - 1].close;
  if (highest === lowest) return -50;
  return ((highest - close) / (highest - lowest)) * -100;
}

function calcCCI(candles, period = 14) {
  if (candles.length < period) return null;
  const slice = candles.slice(-period);
  const tp = slice.map((c) => (c.high + c.low + c.close) / 3);
  const mean = tp.reduce((acc, v) => acc + v, 0) / period;
  const meanDev = tp.reduce((acc, v) => acc + Math.abs(v - mean), 0) / period;
  if (meanDev === 0) return 0;
  return (tp[tp.length - 1] - mean) / (0.015 * meanDev);
}

function calcROC(closes, period = 12) {
  if (closes.length <= period) return null;
  const current = closes[closes.length - 1];
  const prev = closes[closes.length - 1 - period];
  if (!prev) return 0;
  return ((current - prev) / prev) * 100;
}

function calcATR(candles, period = 14) {
  if (candles.length <= period) return null;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((acc, v) => acc + v, 0) / recent.length;
}

function generateFutureTimes(candles, count) {
  const lastTime = candles[candles.length - 1].time;
  if (typeof lastTime === 'number') {
    // 盤中分 K：取最近幾根的最小正時間間隔（避開隔夜休市跳空）向後推演未來雲帶
    let stepSec = 600;
    const diffs = [];
    for (let i = Math.max(1, candles.length - 15); i < candles.length; i++) {
      const prev = candles[i - 1].time;
      const cur = candles[i].time;
      if (typeof prev === 'number' && typeof cur === 'number' && cur > prev) {
        diffs.push(cur - prev);
      }
    }
    if (diffs.length > 0) {
      stepSec = Math.min(...diffs);
    }
    const times = [];
    for (let k = 1; k <= count; k++) {
      times.push(lastTime + stepSec * k);
    }
    return times;
  }

  const dates = [];
  const d = new Date(`${lastTime}T00:00:00Z`);
  while (dates.length < count) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(d.toISOString().slice(0, 10));
    }
  }
  return dates;
}

/**
 * 1. 布林通道 (Bollinger Bands, period=20, multiplier=2)
 */
export function computeBollingerBands(candles, period = 20, mult = 2) {
  if (!Array.isArray(candles) || candles.length < period) {
    return { series: [], summary: null };
  }

  const series = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const middle = sum / period;
    let sqDiffSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - middle;
      sqDiffSum += diff * diff;
    }
    const std = Math.sqrt(sqDiffSum / period);
    const upper = middle + mult * std;
    const lower = middle - mult * std;
    const close = candles[i].close;
    const bandwidth = middle > 0 ? ((upper - lower) / middle) * 100 : 0;
    const percentB = upper !== lower ? (close - lower) / (upper - lower) : 0.5;

    series.push({
      time: candles[i].time,
      upper: round(upper),
      middle: round(middle),
      lower: round(lower),
      bandwidth: round(bandwidth, 2),
      percentB: round(percentB, 3),
    });
  }

  const latest = series[series.length - 1];
  const latestClose = candles[candles.length - 1].close;
  const recentBandwidths = series.slice(-20).map((s) => s.bandwidth);
  const avgBw =
    recentBandwidths.reduce((acc, v) => acc + v, 0) / Math.max(1, recentBandwidths.length);

  let positionCode = 'middle_upper';
  let positionZh = '中軌之上（多方區間）';
  let action = 'neutral';
  let actionZh = '中立';

  if (latest.percentB >= 1) {
    positionCode = 'above_upper';
    positionZh = '突破上軌（強勢／留意短線過熱）';
    action = 'sell';
    actionZh = '觸及上軌／超買';
  } else if (latest.percentB >= 0.85) {
    positionCode = 'near_upper';
    positionZh = '貼近上軌（多頭強勢）';
    action = 'buy';
    actionZh = '偏多強勢';
  } else if (latest.percentB <= 0) {
    positionCode = 'below_lower';
    positionZh = '跌破下軌（超賣／留意止跌反彈）';
    action = 'buy';
    actionZh = '觸及下軌／超賣';
  } else if (latest.percentB <= 0.15) {
    positionCode = 'near_lower';
    positionZh = '貼近下軌（空方弱勢）';
    action = 'sell';
    actionZh = '偏空弱勢';
  } else if (latest.percentB >= 0.5) {
    positionCode = 'middle_upper';
    positionZh = '站上中軌（多頭格局）';
    action = 'buy';
    actionZh = '買進';
  } else {
    positionCode = 'middle_lower';
    positionZh = '位於中軌下方（空頭格局）';
    action = 'sell';
    actionZh = '賣出';
  }

  const isSqueeze = latest.bandwidth <= Math.min(8, avgBw * 0.78);

  return {
    series,
    summary: {
      period,
      multiplier: mult,
      close: latestClose,
      upper: latest.upper,
      middle: latest.middle,
      lower: latest.lower,
      bandwidth: latest.bandwidth,
      percentB: latest.percentB,
      positionCode,
      positionZh,
      isSqueeze,
      squeezeNoteZh: isSqueeze
        ? '布林帶寬收斂壓縮中，近期留意方向性變盤突破'
        : latest.bandwidth > avgBw * 1.25
          ? '布林開口放大中，趨勢波動加劇'
          : '通道寬度處於正常波動區間',
      action,
      actionZh,
    },
  };
}

/**
 * 2. 神奇九轉 (TD Sequential 9-Count Setup — 對齊 moomoo / 富途牛牛官方規則)
 * - 觸發條件：上漲 close[i] > close[i-4]；下跌 close[i] < close[i-4]
 * - 顯示過濾規則（series）：
 *   1. 歷史已結束序列：僅完整連續達 9 根 (1..9) 才永久保留顯示；若於 1..8 中斷則整段隱藏。
 *   2. 最新進行中序列（含最後一根 K 線）：連續達第 6 根起開始預告顯示 (1..6 / 1..7 / 1..8)；未滿 6 根隱藏。
 * - rawSeries 保留全部原始計數，供使用者手動切換「顯示全部」檢視。
 */
export function computeTdSequential(candles) {
  if (!Array.isArray(candles) || candles.length < 5) {
    return { series: [], rawSeries: [], summary: null };
  }

  const runs = [];
  let currentRun = [];
  let currentDir = null; // 'up' | 'down' | null

  const flushRun = () => {
    if (currentRun.length > 0) {
      runs.push({ type: currentDir, points: currentRun });
      currentRun = [];
    }
  };

  for (let i = 4; i < candles.length; i++) {
    const cur = candles[i];
    const ref4 = candles[i - 4];

    if (cur.close > ref4.close) {
      if (currentDir !== 'up' || currentRun.length >= 9) {
        flushRun();
        currentDir = 'up';
      }
      currentRun.push({
        time: cur.time,
        type: 'up',
        count: currentRun.length + 1,
        close: cur.close,
        high: cur.high,
        low: cur.low,
      });
      if (currentRun.length === 9) {
        flushRun();
        currentDir = null;
      }
    } else if (cur.close < ref4.close) {
      if (currentDir !== 'down' || currentRun.length >= 9) {
        flushRun();
        currentDir = 'down';
      }
      currentRun.push({
        time: cur.time,
        type: 'down',
        count: currentRun.length + 1,
        close: cur.close,
        high: cur.high,
        low: cur.low,
      });
      if (currentRun.length === 9) {
        flushRun();
        currentDir = null;
      }
    } else {
      flushRun();
      currentDir = null;
    }
  }
  flushRun();

  const latestCandle = candles[candles.length - 1];
  const rawSeries = [];
  const series = [];
  let lastNine = null;
  let completedCount = 0;

  for (const run of runs) {
    const isCompleted = run.points.length === 9;
    const isActiveTail =
      run.points.length > 0 && run.points[run.points.length - 1].time === latestCandle.time;
    const shouldShowInMoomoo = isCompleted || (isActiveTail && run.points.length >= 6);

    if (isCompleted) {
      completedCount += 1;
      const ninePt = run.points[8];
      lastNine = {
        type: run.type,
        labelZh: run.type === 'up' ? '高 9' : '低 9',
        time: ninePt.time,
        close: ninePt.close,
      };
    }

    for (const pt of run.points) {
      const enriched = { ...pt, completedNine: isCompleted };
      rawSeries.push(enriched);
      if (shouldShowInMoomoo) {
        series.push(enriched);
      }
    }
  }

  const latestPoint =
    rawSeries.length && rawSeries[rawSeries.length - 1].time === latestCandle.time
      ? rawSeries[rawSeries.length - 1]
      : null;

  let currentType = 'none';
  let currentCount = 0;
  let visibleOnChart = false;
  let statusZh = '目前無連續九轉序列';
  let action = 'neutral';
  let actionZh = '中立';

  if (latestPoint) {
    currentType = latestPoint.type;
    currentCount = latestPoint.count;
    visibleOnChart = currentCount >= 6;
    if (currentType === 'up') {
      if (currentCount === 9) {
        statusZh = '已觸發【高 9】上漲衰竭轉折警示（圖表已定型顯示 1–9）';
        action = 'sell';
        actionZh = '高 9 賣出警示';
      } else if (currentCount >= 6) {
        statusZh = `上漲結構 高 ${currentCount}（已達 6 轉預警門檻，圖表預告顯示 1–${currentCount}）`;
        action = currentCount >= 8 ? 'neutral' : 'buy';
        actionZh = `高 ${currentCount} 預警中`;
      } else {
        statusZh = `底層上漲計數 第 ${currentCount} 轉（未滿 6 轉，moomoo 標準圖表隱藏以濾除雜訊）`;
        action = 'neutral';
        actionZh = `醞釀中 (高${currentCount})`;
      }
    } else {
      if (currentCount === 9) {
        statusZh = '已觸發【低 9】下跌止跌反彈轉折訊號（圖表已定型顯示 1–9）';
        action = 'buy';
        actionZh = '低 9 反彈買訊';
      } else if (currentCount >= 6) {
        statusZh = `下跌結構 低 ${currentCount}（已達 6 轉預警門檻，圖表預告顯示 1–${currentCount}）`;
        action = currentCount >= 8 ? 'neutral' : 'sell';
        actionZh = `低 ${currentCount} 預警中`;
      } else {
        statusZh = `底層下跌計數 第 ${currentCount} 轉（未滿 6 轉，moomoo 標準圖表隱藏以濾除雜訊）`;
        action = 'neutral';
        actionZh = `醞釀中 (低${currentCount})`;
      }
    }
  }

  return {
    series,
    rawSeries,
    summary: {
      currentType,
      currentCount,
      visibleOnChart,
      completedCount,
      shortTagZh:
        currentType === 'up'
          ? `高 ${currentCount}`
          : currentType === 'down'
            ? `低 ${currentCount}`
            : '無序列',
      statusZh,
      action,
      actionZh,
      lastNine,
    },
  };
}

/**
 * 3. 一目均衡表 / 雲帶 (Ichimoku Cloud: 9, 26, 52, displacement 26)
 */
export function computeIchimoku(candles, tenkanP = 9, kijunP = 26, spanBP = 52, shift = 26) {
  if (!Array.isArray(candles) || candles.length < spanBP) {
    return { tenkan: [], kijun: [], cloud: [], summary: null };
  }

  const donchianMid = (endIdx, period) => {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = endIdx - period + 1; j <= endIdx; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    return (hi + lo) / 2;
  };

  const futureDates = generateFutureTimes(candles, shift);
  const allTimes = [...candles.map((c) => c.time), ...futureDates];

  const tenkan = [];
  const kijun = [];
  const cloud = [];

  for (let i = 0; i < candles.length; i++) {
    const tVal = i >= tenkanP - 1 ? donchianMid(i, tenkanP) : null;
    const kVal = i >= kijunP - 1 ? donchianMid(i, kijunP) : null;
    if (tVal !== null) tenkan.push({ time: candles[i].time, value: round(tVal) });
    if (kVal !== null) kijun.push({ time: candles[i].time, value: round(kVal) });

    if (tVal !== null && kVal !== null && i >= spanBP - 1) {
      const spanA = (tVal + kVal) / 2;
      const spanB = donchianMid(i, spanBP);
      const targetTime = allTimes[i + shift];
      if (targetTime) {
        cloud.push({
          time: targetTime,
          spanA: round(spanA),
          spanB: round(spanB),
        });
      }
    }
  }

  const latestCandle = candles[candles.length - 1];
  const latestTenkan = tenkan[tenkan.length - 1]?.value ?? null;
  const latestKijun = kijun[kijun.length - 1]?.value ?? null;
  // Current cloud at the latest candle's time (shifted 26 bars ago)
  const currentCloud = cloud.find((c) => c.time === latestCandle.time) || cloud[cloud.length - 1];
  const futureCloud = cloud[cloud.length - 1];

  const close = latestCandle.close;
  const cloudTop = currentCloud ? Math.max(currentCloud.spanA, currentCloud.spanB) : close;
  const cloudBottom = currentCloud ? Math.min(currentCloud.spanA, currentCloud.spanB) : close;
  const isBullCloud = futureCloud ? futureCloud.spanA >= futureCloud.spanB : true;

  let positionZh = '位於雲帶內部（盤整震盪區）';
  let action = 'neutral';
  let actionZh = '雲中震盪';

  if (close > cloudTop) {
    positionZh = '站上雲帶上方（多頭強勢支撐）';
    action = 'buy';
    actionZh = latestTenkan !== null && latestKijun !== null && latestTenkan >= latestKijun ? '雲上多頭' : '雲上偏多';
  } else if (close < cloudBottom) {
    positionZh = '跌破雲帶下方（空頭壓力壓制）';
    action = 'sell';
    actionZh = latestTenkan !== null && latestKijun !== null && latestTenkan <= latestKijun ? '雲下空頭' : '雲下偏空';
  }

  const tkCrossZh =
    latestTenkan !== null && latestKijun !== null
      ? latestTenkan >= latestKijun
        ? '轉換線在基準線之上（多頭排列）'
        : '轉換線在基準線之下（空頭排列）'
      : '—';

  return {
    tenkan,
    kijun,
    cloud,
    summary: {
      tenkan: latestTenkan,
      kijun: latestKijun,
      spanA: currentCloud?.spanA ?? null,
      spanB: currentCloud?.spanB ?? null,
      futureCloudZh: isBullCloud ? '未來雲帶：多頭綠雲' : '未來雲帶：空頭紅雲',
      isBullCloud,
      positionZh,
      tkCrossZh,
      action,
      actionZh,
    },
  };
}

/**
 * 4. EMA 彩虹均線飄帶 (EMA Ribbon: 8, 13, 21, 28, 35, 45, 55, 70, 89, 120)
 */
export function computeEmaRibbon(candles) {
  const specs = [
    { period: 8, color: '#fde047' },
    { period: 13, color: '#facc15' },
    { period: 21, color: '#fbbf24' },
    { period: 28, color: '#fb923c' },
    { period: 35, color: '#f97316' },
    { period: 45, color: '#f87171' },
    { period: 55, color: '#ef4444' },
    { period: 70, color: '#ec4899' },
    { period: 89, color: '#c084fc' },
    { period: 120, color: '#818cf8' },
  ];

  const lines = [];
  const latestValues = [];

  for (const s of specs) {
    const pts = calcAlignedEMASeries(candles, s.period);
    if (pts.length > 0) {
      lines.push({ period: s.period, color: s.color, points: pts });
      latestValues.push({ period: s.period, value: pts[pts.length - 1].value });
    }
  }

  if (latestValues.length < 4) {
    return { lines, summary: null };
  }

  let bullPairs = 0;
  let totalPairs = 0;
  for (let i = 0; i < latestValues.length - 1; i++) {
    totalPairs++;
    if (latestValues[i].value > latestValues[i + 1].value) bullPairs++;
  }

  const fast = latestValues[0].value;
  const slow = latestValues[latestValues.length - 1].value;
  const spreadPct = slow > 0 ? round(((fast - slow) / slow) * 100, 2) : 0;
  const bullRatio = bullPairs / totalPairs;

  let stateZh = '飄帶糾結盤整（醞釀變盤方向）';
  let action = 'neutral';
  let actionZh = '糾結盤整';

  if (bullRatio >= 0.85 && spreadPct >= 2) {
    stateZh = '多頭彩虹發散展開（強勢順勢趨勢）';
    action = 'buy';
    actionZh = '多頭發散';
  } else if (bullRatio >= 0.65) {
    stateZh = '短均線轉強上揚（多頭排列形成中）';
    action = 'buy';
    actionZh = '偏多排列';
  } else if (bullRatio <= 0.15 && spreadPct <= -2) {
    stateZh = '空頭彩虹向下發散（明顯空方趨勢）';
    action = 'sell';
    actionZh = '空頭發散';
  } else if (bullRatio <= 0.35) {
    stateZh = '短均線轉弱下彎（空頭排列形成中）';
    action = 'sell';
    actionZh = '偏空排列';
  }

  return {
    lines,
    summary: {
      fastPeriod: latestValues[0].period,
      slowPeriod: latestValues[latestValues.length - 1].period,
      fastValue: fast,
      slowValue: slow,
      spreadPct,
      bullPairs,
      totalPairs,
      stateZh,
      action,
      actionZh,
    },
  };
}

/**
 * 5. Vegas 維加斯隧道 (EMA 12 過濾線 + EMA 144/169 主隧道 + EMA 576/676 長週期隧道)
 */
export function computeVegasTunnel(candles) {
  const ema12 = calcAlignedEMASeries(candles, 12);
  const ema144 = calcAlignedEMASeries(candles, 144);
  const ema169 = calcAlignedEMASeries(candles, 169);
  const ema576 = calcAlignedEMASeries(candles, 576);
  const ema676 = calcAlignedEMASeries(candles, 676);

  const map144 = new Map(ema144.map((p) => [p.time, p.value]));
  const tunnel1 = ema169
    .filter((p) => map144.has(p.time))
    .map((p) => ({
      time: p.time,
      ema144: map144.get(p.time),
      ema169: p.value,
    }));

  const map576 = new Map(ema576.map((p) => [p.time, p.value]));
  const tunnel2 = ema676
    .filter((p) => map576.has(p.time))
    .map((p) => ({
      time: p.time,
      ema576: map576.get(p.time),
      ema676: p.value,
    }));

  if (tunnel1.length === 0) {
    return { ema12, tunnel1, tunnel2, summary: null };
  }

  const latestClose = candles[candles.length - 1].close;
  const latest12 = ema12[ema12.length - 1]?.value ?? null;
  const lastT1 = tunnel1[tunnel1.length - 1];
  const lastT2 = tunnel2.length ? tunnel2[tunnel2.length - 1] : null;
  const upper = Math.max(lastT1.ema144, lastT1.ema169);
  const lower = Math.min(lastT1.ema144, lastT1.ema169);
  const isBullTunnel = lastT1.ema144 >= lastT1.ema169;

  let positionZh = '進入 Vegas 隧道區間（多空支撐壓力拉鋸）';
  let action = 'neutral';
  let actionZh = '回踩隧道';

  if (latestClose > upper) {
    const distPct = ((latestClose - upper) / upper) * 100;
    positionZh =
      distPct <= 3
        ? '站上 Vegas 隧道上緣（黃金回踩支撐觀察）'
        : '穩居 Vegas 隧道上方（中長線多頭軌道）';
    action = 'buy';
    actionZh = isBullTunnel ? '隧道上方多頭' : '站上隧道轉強';
  } else if (latestClose < lower) {
    positionZh = '跌破 Vegas 隧道下緣（中長線轉弱反壓）';
    action = 'sell';
    actionZh = !isBullTunnel ? '隧道下方空頭' : '跌破隧道轉弱';
  }

  return {
    ema12,
    tunnel1,
    tunnel2,
    summary: {
      ema12: latest12,
      ema144: lastT1.ema144,
      ema169: lastT1.ema169,
      ema576: lastT2?.ema576 ?? null,
      ema676: lastT2?.ema676 ?? null,
      isBullTunnel,
      positionZh,
      action,
      actionZh,
    },
  };
}

/**
 * 6. 超級趨勢 (Supertrend: ATR 10, Multiplier 3)
 */
export function computeSupertrend(candles, period = 10, mult = 3) {
  if (!Array.isArray(candles) || candles.length <= period + 2) {
    return { series: [], summary: null };
  }

  const trs = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prevClose = candles[i - 1].close;
    trs.push(
      Math.max(
        cur.high - cur.low,
        Math.abs(cur.high - prevClose),
        Math.abs(cur.low - prevClose)
      )
    );
  }

  // Wilder's RMA for ATR
  const atrs = new Array(candles.length).fill(null);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += trs[i];
  let atr = sum / period;
  atrs[period - 1] = atr;
  for (let i = period; i < candles.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    atrs[i] = atr;
  }

  const finalUpper = new Array(candles.length).fill(null);
  const finalLower = new Array(candles.length).fill(null);
  const direction = new Array(candles.length).fill(1);
  const series = [];

  for (let i = period - 1; i < candles.length; i++) {
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUpper = hl2 + mult * atrs[i];
    const basicLower = hl2 - mult * atrs[i];

    if (i === period - 1) {
      finalUpper[i] = basicUpper;
      finalLower[i] = basicLower;
      direction[i] = candles[i].close >= hl2 ? 1 : -1;
    } else {
      const prevClose = candles[i - 1].close;
      finalUpper[i] =
        basicUpper < finalUpper[i - 1] || prevClose > finalUpper[i - 1]
          ? basicUpper
          : finalUpper[i - 1];
      finalLower[i] =
        basicLower > finalLower[i - 1] || prevClose < finalLower[i - 1]
          ? basicLower
          : finalLower[i - 1];

      const prevDir = direction[i - 1];
      if (prevDir === -1 && candles[i].close > finalUpper[i]) {
        direction[i] = 1;
      } else if (prevDir === 1 && candles[i].close < finalLower[i]) {
        direction[i] = -1;
      } else {
        direction[i] = prevDir;
      }
    }

    const stVal = direction[i] === 1 ? finalLower[i] : finalUpper[i];
    series.push({
      time: candles[i].time,
      value: round(stVal),
      close: candles[i].close,
      direction: direction[i],
    });
  }

  const latest = series[series.length - 1];
  const prev = series[series.length - 2];
  const flipped = prev ? latest.direction !== prev.direction : false;
  const distPct = latest.value > 0 ? round(((latest.close - latest.value) / latest.value) * 100, 2) : 0;
  const isBull = latest.direction === 1;

  return {
    series,
    summary: {
      period,
      multiplier: mult,
      direction: latest.direction,
      value: latest.value,
      distancePct: distPct,
      flipped,
      statusZh: isBull
        ? flipped
          ? `剛翻多！移動停利支撐線：${latest.value}`
          : `多頭趨勢保護中（移動停利線 ${latest.value}，安全距離 +${Math.abs(distPct)}%）`
        : flipped
          ? `剛翻空跌破！上方反壓線：${latest.value}`
          : `空頭趨勢壓制中（上方翻多壓力線 ${latest.value}，距離 ${distPct}%）`,
      action: isBull ? 'buy' : 'sell',
      actionZh: isBull ? (flipped ? '剛翻多買進' : '多頭保護') : flipped ? '剛翻空賣出' : '空頭壓制',
    },
  };
}

/**
 * 通達信／富途標準遞迴 EMA(X, N)
 * EMA[0] = X[0]；EMA[i] = (2 * X[i] + (N - 1) * EMA[i - 1]) / (N + 1)
 */
function calcRecursiveEMASeries(values, period) {
  if (!Array.isArray(values) || values.length === 0) return [];
  const k = 2 / (period + 1);
  const out = new Array(values.length);
  let ema = values[0];
  out[0] = ema;
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

/**
 * 7. NX 黃藍梯子／飄帶 (主圖雙層梯子指標)
 * - 藍短梯：A = EMA(H, 24), B = EMA(L, 23)，A > B 時繪製亮藍梯子 (#0099FF / 通達信 COLORFF9900)
 * - 黃長梯：A1 = EMA(H, 89), B1 = EMA(L, 90)，A1 > B1 時繪製亮黃飄帶 (#FACC15 / COLORYELLOW)
 */
export function computeNxRibbon(candles) {
  if (!Array.isArray(candles) || candles.length < 2) {
    return { series: [], summary: null };
  }

  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  const aSeries = calcRecursiveEMASeries(highs, 24);
  const bSeries = calcRecursiveEMASeries(lows, 23);
  const a1Series = calcRecursiveEMASeries(highs, 89);
  const b1Series = calcRecursiveEMASeries(lows, 90);

  const series = candles.map((c, i) => ({
    time: c.time,
    a: round(aSeries[i]),
    b: round(bSeries[i]),
    a1: round(a1Series[i]),
    b1: round(b1Series[i]),
  }));

  const latest = series[series.length - 1];
  const latestClose = candles[candles.length - 1].close;
  const shortMid = (latest.a + latest.b) / 2;
  const longMid = (latest.a1 + latest.b1) / 2;
  const shortUpper = Math.max(latest.a, latest.b);
  const shortLower = Math.min(latest.a, latest.b);
  const longUpper = Math.max(latest.a1, latest.b1);
  const longLower = Math.min(latest.a1, latest.b1);

  const blueAboveYellow = shortMid > longMid;
  const blueClearAboveYellow = shortLower > longUpper;
  const blueClearBelowYellow = shortUpper < longLower;
  const shortFillActive = latest.a > latest.b;
  const longFillActive = latest.a1 > latest.b1;
  const warmedUp = candles.length >= 90;

  // 計算藍黃中軸間距 (%)、藍帶斜率是否向上、是否正在向上收斂準備穿越黃帶（金叉醞釀）或近 5 根剛上穿金叉
  const lookback = Math.min(5, series.length - 1);
  const prevRef = series[series.length - 1 - lookback];
  const prev1 = series[series.length - 2];
  const prevShortMid = (prevRef.a + prevRef.b) / 2;
  const prevLongMid = (prevRef.a1 + prevRef.b1) / 2;
  const prev1ShortMid = (prev1.a + prev1.b) / 2;

  const gapPct = longMid > 0 ? round(((shortMid - longMid) / longMid) * 100, 2) : 0;
  const prevGapPct = prevLongMid > 0 ? ((prevShortMid - prevLongMid) / prevLongMid) * 100 : 0;
  const blueSlopeUp = shortMid > prevShortMid && shortMid >= prev1ShortMid * 0.9995;
  const convergingUp = gapPct > prevGapPct + 0.15;

  // 檢查過去 1~5 根內是否曾經處於藍在黃下（用來判定「剛上穿金叉」）
  let wasBelowRecently = false;
  for (let i = Math.max(0, series.length - 1 - lookback); i < series.length - 1; i++) {
    const sm = (series[i].a + series[i].b) / 2;
    const lm = (series[i].a1 + series[i].b1) / 2;
    if (sm <= lm) {
      wasBelowRecently = true;
      break;
    }
  }

  // 藍帶向上準備穿過黃帶（金叉醞釀）：藍在黃下或剛貼齊 (-4.8% ~ +0.35%)、藍帶向上翻揚、藍黃間距快速收斂，且價格撐在藍梯附近以上
  const isGoldenImminent =
    warmedUp &&
    gapPct >= -4.8 &&
    gapPct <= 0.35 &&
    blueSlopeUp &&
    convergingUp &&
    latestClose >= shortLower * 0.985;

  // 藍帶剛上穿黃帶（近 5 根剛完成金叉）
  const isJustCrossedUp =
    warmedUp && blueAboveYellow && wasBelowRecently && blueSlopeUp && gapPct <= 4.0;

  let crossState = blueAboveYellow ? 'bull_trend' : 'bear_trend';
  let crossTagZh = blueAboveYellow ? '藍在黃上' : '藍在黃下';
  if (isGoldenImminent) {
    crossState = 'golden_imminent';
    crossTagZh = '藍帶向上準備穿黃帶';
  } else if (isJustCrossedUp) {
    crossState = 'just_crossed_up';
    crossTagZh = '藍帶剛上穿黃帶';
  }

  let arrangementZh = '藍梯與黃梯交纏（多空趨勢轉換區）';
  if (isGoldenImminent) {
    arrangementZh = `藍梯向上翻揚逼近黃梯（距黃梯 ${gapPct.toFixed(1)}%，準備上穿金叉）`;
  } else if (isJustCrossedUp) {
    arrangementZh = `藍梯近 5 根剛由下往上穿越黃梯（新多頭金叉成型）`;
  } else if (blueClearAboveYellow) {
    arrangementZh = '藍梯完全位於黃梯上方（標準多頭雙梯排列）';
  } else if (blueAboveYellow) {
    arrangementZh = '藍梯中軸站上黃梯（偏多結構形成中）';
  } else if (blueClearBelowYellow) {
    arrangementZh = '藍梯完全位於黃梯下方（標準空頭雙梯壓制）';
  } else {
    arrangementZh = '藍梯中軸落於黃梯下方（偏空反壓結構）';
  }

  let positionZh = '股價位於雙梯區間內（支撐與壓力拉鋸震盪）';
  let action = 'neutral';
  let actionZh = '雙梯交纏震盪';

  if (isGoldenImminent) {
    positionZh = '藍帶由下往上快速逼近黃帶，且股價站穩藍梯附近（空翻多金叉醞釀）';
    action = 'buy';
    actionZh = '藍帶準備穿黃帶';
  } else if (isJustCrossedUp) {
    positionZh = '藍帶剛由下往上穿越黃帶完成金叉（波段轉強起漲觀察）';
    action = 'buy';
    actionZh = '藍帶剛上穿黃帶';
  } else if (blueAboveYellow && latestClose > shortUpper) {
    positionZh = '股價穩站藍梯上緣上方，且藍在黃上（多頭主升波段）';
    action = 'buy';
    actionZh = '藍在黃上多頭';
  } else if (blueAboveYellow && latestClose >= longLower) {
    positionZh =
      latestClose >= shortLower
        ? '股價回踩藍色短週期梯子區間（強勢回測支撐觀察）'
        : '股價回踩黃色長週期飄帶支撐（波段防守觀察點）';
    action = 'buy';
    actionZh = '回踩梯子支撐';
  } else if (!blueAboveYellow && latestClose < shortLower) {
    positionZh = '股價跌破藍梯下緣，且藍在黃下（空頭弱勢壓制）';
    action = 'sell';
    actionZh = '藍在黃下空頭';
  } else if (latestClose < longLower) {
    positionZh = '股價跌破黃色長週期飄帶下緣（中長線轉弱反壓）';
    action = 'sell';
    actionZh = '跌破黃梯轉弱';
  } else if (!blueAboveYellow && latestClose > longUpper) {
    positionZh = '股價反彈突破黃梯上緣（留意空翻多結構轉換）';
    action = 'neutral';
    actionZh = '反彈挑戰黃梯';
  }

  return {
    series,
    summary: {
      a: latest.a,
      b: latest.b,
      a1: latest.a1,
      b1: latest.b1,
      shortFillActive,
      longFillActive,
      blueAboveYellow,
      warmedUp,
      gapPct,
      blueSlopeUp,
      crossState,
      crossTagZh,
      arrangementZh,
      positionZh,
      action,
      actionZh,
    },
  };
}

function scoreToRating(buy, sell, total) {
  if (total === 0) return { code: 'neutral', labelZh: '中立', score: 0 };
  const diffRatio = (buy - sell) / total;
  if (diffRatio >= 0.45) return { code: 'strong_buy', labelZh: '強力買進', score: diffRatio };
  if (diffRatio >= 0.15) return { code: 'buy', labelZh: '買進', score: diffRatio };
  if (diffRatio <= -0.45) return { code: 'strong_sell', labelZh: '強力賣出', score: diffRatio };
  if (diffRatio <= -0.15) return { code: 'sell', labelZh: '賣出', score: diffRatio };
  return { code: 'neutral', labelZh: '中立', score: diffRatio };
}

function computePivots(prevCandle) {
  if (!prevCandle) return null;
  const { high: H, low: L, close: C } = prevCandle;
  const P = (H + L + C) / 3;
  const range = H - L;

  return {
    classic: {
      nameZh: '標準樞軸點 (Classic)',
      s3: round(L - 2 * (H - P)),
      s2: round(P - range),
      s1: round(2 * P - H),
      pivot: round(P),
      r1: round(2 * P - L),
      r2: round(P + range),
      r3: round(H + 2 * (P - L)),
    },
    fibonacci: {
      nameZh: '費波那契 (Fibonacci)',
      s3: round(P - 1.0 * range),
      s2: round(P - 0.618 * range),
      s1: round(P - 0.382 * range),
      pivot: round(P),
      r1: round(P + 0.382 * range),
      r2: round(P + 0.618 * range),
      r3: round(P + 1.0 * range),
    },
    camarilla: {
      nameZh: '卡瑪利拉 (Camarilla)',
      s3: round(C - (range * 1.1) / 4),
      s2: round(C - (range * 1.1) / 6),
      s1: round(C - (range * 1.1) / 12),
      pivot: round(P),
      r1: round(C + (range * 1.1) / 12),
      r2: round(C + (range * 1.1) / 6),
      r3: round(C + (range * 1.1) / 4),
    },
  };
}

export function computeTechnicalSummary(candles) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      overall: { code: 'neutral', labelZh: '資料不足', score: 0, buy: 0, neutral: 0, sell: 0 },
      movingAveragesSummary: { code: 'neutral', labelZh: '資料不足', buy: 0, sell: 0 },
      oscillatorsSummary: { code: 'neutral', labelZh: '資料不足', buy: 0, neutral: 0, sell: 0 },
      movingAverages: [],
      oscillators: [],
      pivots: null,
      bollinger: { series: [], summary: null },
      tdSequential: { series: [], rawSeries: [], summary: null },
      ichimoku: { tenkan: [], kijun: [], cloud: [], summary: null },
      emaRibbon: { lines: [], summary: null },
      vegasTunnel: { ema12: [], tunnel1: [], tunnel2: [], summary: null },
      supertrend: { series: [], summary: null },
      nxRibbon: { series: [], summary: null },
    };
  }

  const closes = candles.map((c) => c.close);
  const latestClose = closes[closes.length - 1];

  // 1. Moving Averages (SMA + EMA: 5, 10, 20, 30, 60, 120, 200)
  const maPeriods = [5, 10, 20, 30, 60, 120, 200];
  const movingAverages = [];
  let maBuy = 0;
  let maSell = 0;

  for (const period of maPeriods) {
    const sma = calcSMA(closes, period);
    const ema = calcEMA(closes, period);
    if (sma === null && ema === null) continue;

    const smaSignal = sma !== null ? (latestClose >= sma ? 'buy' : 'sell') : 'neutral';
    const emaSignal = ema !== null ? (latestClose >= ema ? 'buy' : 'sell') : 'neutral';

    if (smaSignal === 'buy') maBuy += 1;
    else if (smaSignal === 'sell') maSell += 1;

    if (emaSignal === 'buy') maBuy += 1;
    else if (emaSignal === 'sell') maSell += 1;

    movingAverages.push({
      period,
      labelZh: `MA${period}`,
      smaValue: round(sma),
      smaAction: smaSignal,
      smaActionZh: smaSignal === 'buy' ? '買進' : smaSignal === 'sell' ? '賣出' : '中立',
      emaValue: round(ema),
      emaAction: emaSignal,
      emaActionZh: emaSignal === 'buy' ? '買進' : emaSignal === 'sell' ? '賣出' : '中立',
    });
  }

  // 2. Cloud / Ribbon / Trend Systems
  const bollinger = computeBollingerBands(candles, 20, 2);
  const tdSequential = computeTdSequential(candles);
  const ichimoku = computeIchimoku(candles);
  const emaRibbon = computeEmaRibbon(candles);
  const vegasTunnel = computeVegasTunnel(candles);
  const supertrend = computeSupertrend(candles, 10, 3);
  const nxRibbon = computeNxRibbon(candles);

  // 3. Oscillators & Trend Signal Table
  const oscillators = [];
  let oscBuy = 0;
  let oscSell = 0;
  let oscNeutral = 0;

  const pushOsc = (nameZh, value, action, actionZh) => {
    if (value === null || Number.isNaN(value)) return;
    if (action === 'buy') oscBuy += 1;
    else if (action === 'sell') oscSell += 1;
    else oscNeutral += 1;
    oscillators.push({ nameZh, value: round(value, 2), action, actionZh });
  };

  if (tdSequential.summary) {
    const signedCount =
      tdSequential.summary.currentType === 'up'
        ? tdSequential.summary.currentCount
        : tdSequential.summary.currentType === 'down'
          ? -tdSequential.summary.currentCount
          : 0;
    pushOsc(
      '神奇九轉 (TD Sequential)',
      signedCount,
      tdSequential.summary.action,
      tdSequential.summary.actionZh
    );
  }

  if (bollinger.summary) {
    pushOsc(
      '布林通道 %B (20, 2)',
      bollinger.summary.percentB * 100,
      bollinger.summary.action,
      bollinger.summary.actionZh
    );
  }

  if (supertrend.summary) {
    pushOsc(
      '超級趨勢 (Supertrend 10, 3)',
      supertrend.summary.value,
      supertrend.summary.action,
      supertrend.summary.actionZh
    );
  }

  if (ichimoku.summary && ichimoku.summary.spanA !== null) {
    pushOsc(
      '一目均衡表雲帶 (Ichimoku)',
      ichimoku.summary.spanA,
      ichimoku.summary.action,
      ichimoku.summary.actionZh
    );
  }

  if (emaRibbon.summary) {
    pushOsc(
      'EMA 彩虹均線飄帶 (發散度 %)',
      emaRibbon.summary.spreadPct,
      emaRibbon.summary.action,
      emaRibbon.summary.actionZh
    );
  }

  if (vegasTunnel.summary) {
    pushOsc(
      'Vegas 隧道 (EMA 144/169)',
      vegasTunnel.summary.ema144,
      vegasTunnel.summary.action,
      vegasTunnel.summary.actionZh
    );
  }

  if (nxRibbon.summary) {
    pushOsc(
      'NX 黃藍梯子 (24/23 · 89/90)',
      nxRibbon.summary.a,
      nxRibbon.summary.action,
      nxRibbon.summary.actionZh
    );
  }

  const rsi = calcRSI(closes, 14);
  if (rsi !== null) {
    if (rsi < 30) pushOsc('RSI (14) 相對強弱指標', rsi, 'buy', '超賣／買進');
    else if (rsi > 70) pushOsc('RSI (14) 相對強弱指標', rsi, 'sell', '超買／賣出');
    else if (rsi >= 55) pushOsc('RSI (14) 相對強弱指標', rsi, 'buy', '買進');
    else if (rsi <= 45) pushOsc('RSI (14) 相對強弱指標', rsi, 'sell', '賣出');
    else pushOsc('RSI (14) 相對強弱指標', rsi, 'neutral', '中立');
  }

  const macdObj = calcMACD(closes);
  if (macdObj) {
    if (macdObj.histogram > 0 && macdObj.macd > 0) {
      pushOsc('MACD (12, 26) 指數平滑異同均線', macdObj.macd, 'buy', '買進');
    } else if (macdObj.histogram < 0 && macdObj.macd < 0) {
      pushOsc('MACD (12, 26) 指數平滑異同均線', macdObj.macd, 'sell', '賣出');
    } else if (macdObj.histogram > 0) {
      pushOsc('MACD (12, 26) 指數平滑異同均線', macdObj.macd, 'buy', '多頭轉強');
    } else {
      pushOsc('MACD (12, 26) 指數平滑異同均線', macdObj.macd, 'sell', '空頭轉弱');
    }
  }

  const stoch = calcStoch(candles, 14);
  if (stoch !== null) {
    if (stoch < 20) pushOsc('STOCH (14) 隨機指標', stoch, 'buy', '超賣／買進');
    else if (stoch > 80) pushOsc('STOCH (14) 隨機指標', stoch, 'sell', '超買／賣出');
    else if (stoch >= 55) pushOsc('STOCH (14) 隨機指標', stoch, 'buy', '買進');
    else if (stoch <= 45) pushOsc('STOCH (14) 隨機指標', stoch, 'sell', '賣出');
    else pushOsc('STOCH (14) 隨機指標', stoch, 'neutral', '中立');
  }

  const cci = calcCCI(candles, 14);
  if (cci !== null) {
    if (cci > 100) pushOsc('CCI (14) 順勢指標', cci, 'buy', '買進');
    else if (cci < -100) pushOsc('CCI (14) 順勢指標', cci, 'sell', '賣出');
    else pushOsc('CCI (14) 順勢指標', cci, 'neutral', '中立');
  }

  const willR = calcWilliamsR(candles, 14);
  if (willR !== null) {
    if (willR < -80) pushOsc('Williams %R (14) 威廉指標', willR, 'buy', '超賣／買進');
    else if (willR > -20) pushOsc('Williams %R (14) 威廉指標', willR, 'sell', '超買／賣出');
    else pushOsc('Williams %R (14) 威廉指標', willR, 'neutral', '中立');
  }

  const roc = calcROC(closes, 12);
  if (roc !== null) {
    if (roc > 1.5) pushOsc('ROC (12) 價格變動率', roc, 'buy', '買進');
    else if (roc < -1.5) pushOsc('ROC (12) 價格變動率', roc, 'sell', '賣出');
    else pushOsc('ROC (12) 價格變動率', roc, 'neutral', '中立');
  }

  const atr = calcATR(candles, 14);
  if (atr !== null) {
    const volPct = (atr / latestClose) * 100;
    pushOsc(
      'ATR (14) 真實波動幅度',
      atr,
      'neutral',
      volPct > 3 ? '高波動' : volPct < 1.2 ? '低波動' : '正常波動'
    );
  }

function computeReversalTechMetrics(candles, nxRibbon, tdSequential) {
  if (!candles || candles.length < 60 || !nxRibbon?.summary) return null;

  const n = candles.length;
  const latest = candles[n - 1];
  const latestClose = latest.close;

  // 1. 計算近 60 日高點到近 25 日低點的回撤深度
  const look60Start = Math.max(0, n - 60);
  let peak60 = 0;
  for (let i = look60Start; i < n; i++) {
    if (candles[i].high > peak60) peak60 = candles[i].high;
  }

  const look25Start = Math.max(0, n - 25);
  let low25 = Infinity;
  let low25Idx = n - 1;
  for (let i = look25Start; i < n; i++) {
    if (candles[i].low < low25) {
      low25 = candles[i].low;
      low25Idx = i;
    }
  }
  const drawdown60Pct =
    peak60 > 0 && Number.isFinite(low25) ? round(((low25 - peak60) / peak60) * 100, 1) : 0;

  // 2. 計算近 20 日每日 RSI(14) 最低值，偵測是否曾經歷超賣出清
  const closes = candles.map((c) => c.close);
  let minRsi20 = 100;
  const rsiStart = Math.max(15, n - 20);
  for (let i = rsiStart; i < n; i++) {
    const r = calcRSI(closes.slice(0, i + 1), 14);
    if (r !== null && r < minRsi20) minRsi20 = r;
  }
  if (minRsi20 === 100) minRsi20 = calcRSI(closes, 14) ?? 50;
  minRsi20 = round(minRsi20, 1);

  // 檢查近 20 日是否出現神奇九轉低 6~9（買方轉折）
  const tdMarkers = tdSequential?.markers || [];
  const recentWindowStartTime = candles[Math.max(0, n - 20)].time;
  const hasRecentTdLow =
    (tdSequential?.summary?.currentType === 'buy' && (tdSequential?.summary?.currentCount || 0) >= 6) ||
    tdMarkers.some(
      (m) =>
        m.type === 'buy' &&
        (m.count >= 8 || m.isNine) &&
        String(m.time) >= String(recentWindowStartTime)
    );

  // 3. 均量與爆量／縮量比值
  const avgVol20Start = Math.max(0, n - 20);
  let volSum20 = 0;
  for (let i = avgVol20Start; i < n; i++) volSum20 += candles[i].volume || 0;
  const avgVol20 = volSum20 / Math.max(1, n - avgVol20Start);

  let volSum5 = 0;
  for (let i = Math.max(0, n - 5); i < n; i++) volSum5 += candles[i].volume || 0;
  const avgVol5 = volSum5 / Math.min(5, n);
  const volRatio5v20 = avgVol20 > 0 ? round(avgVol5 / avgVol20, 2) : 1;

  let volSum2 = 0;
  for (let i = Math.max(0, n - 2); i < n; i++) volSum2 += candles[i].volume || 0;
  const volRatio2v20 = avgVol20 > 0 ? round(volSum2 / Math.min(2, n) / avgVol20, 2) : 1;

  // 低點附近 ±3 根是否出現爆量換手、以及低點後 1~5 根是否出現長紅反包
  let maxVolNearLowRatio = 0;
  for (let i = Math.max(0, low25Idx - 3); i <= Math.min(n - 1, low25Idx + 3); i++) {
    const ratio = avgVol20 > 0 ? (candles[i].volume || 0) / avgVol20 : 0;
    if (ratio > maxVolNearLowRatio) maxVolNearLowRatio = ratio;
  }
  let maxReboundGainPct = 0;
  let hasReboundVol = false;
  for (let i = Math.max(1, low25Idx); i <= Math.min(n - 1, low25Idx + 5); i++) {
    const prevC = candles[i - 1].close;
    const gainPct = prevC > 0 ? ((candles[i].close - prevC) / prevC) * 100 : 0;
    if (gainPct > maxReboundGainPct) {
      maxReboundGainPct = gainPct;
      hasReboundVol = avgVol20 > 0 && (candles[i].volume || 0) >= avgVol20 * 1.0;
    }
  }
  const bounceFromLowPct = low25 > 0 ? ((latestClose - low25) / low25) * 100 : 0;

  // === 維度一：情緒錯殺與超賣出清 (flushScore, 0~25) ===
  let flushScore = 0;
  const tags = [];
  if (drawdown60Pct <= -18) {
    flushScore += 8;
    tags.push(`回撤 ${drawdown60Pct}%`);
  } else if (drawdown60Pct <= -12) {
    flushScore += 5;
    tags.push(`回撤 ${drawdown60Pct}%`);
  } else if (drawdown60Pct <= -8) {
    flushScore += 2;
  }

  if (minRsi20 <= 32 || hasRecentTdLow) {
    flushScore += 6;
    tags.push(hasRecentTdLow ? '九轉見底' : `超賣RSI ${minRsi20}`);
  } else if (minRsi20 <= 38) {
    flushScore += 3;
  }

  if (maxVolNearLowRatio >= 1.4) flushScore += 5;
  else if (maxVolNearLowRatio >= 1.15) flushScore += 3;

  if ((maxReboundGainPct >= 4.0 && hasReboundVol) || bounceFromLowPct >= 8.0) {
    flushScore += 6;
  } else if (maxReboundGainPct >= 2.5 || bounceFromLowPct >= 4.0) {
    flushScore += 3;
  }

  // === 維度三：量縮築底與 NX 飄帶收斂結構 (structureScore, 0~30) ===
  let structureScore = 0;
  const nx = nxRibbon.summary;
  const shortUpper = Math.max(nx.a, nx.b);
  const shortLower = Math.min(nx.a, nx.b);
  const shortMid = (nx.a + nx.b) / 2;
  const longUpper = Math.max(nx.a1, nx.b1);

  const notMakingFreshLow = low25Idx <= n - 3;
  if (latestClose >= low25 * 1.03 && notMakingFreshLow) {
    structureScore += 6;
  } else if (latestClose >= low25 * 1.01 && low25Idx <= n - 2) {
    structureScore += 3;
  }

  const effectiveShrink = Math.min(volRatio5v20, volRatio2v20);
  if (latestClose >= low25 * 1.02 && effectiveShrink <= 0.82) {
    structureScore += 8;
    tags.push(`縮量 ${effectiveShrink}x`);
  } else if (latestClose >= low25 * 1.01 && effectiveShrink <= 1.0) {
    structureScore += 5;
  } else if (effectiveShrink <= 1.2) {
    structureScore += 2;
  }

  if (nx.crossState === 'golden_imminent') {
    structureScore += 16;
    tags.push('NX準備穿黃帶');
  } else if (nx.crossState === 'just_crossed_up') {
    structureScore += 16;
    tags.push('NX剛上穿黃帶');
  } else if (
    nx.warmedUp &&
    nx.blueSlopeUp &&
    nx.gapPct >= -7.5 &&
    nx.gapPct <= 2.0 &&
    latestClose >= shortLower * 0.98
  ) {
    structureScore += 11;
    tags.push('藍帶拐頭向上');
  } else if (nx.warmedUp && nx.blueAboveYellow && nx.gapPct <= 6.0 && latestClose >= shortLower) {
    structureScore += 8;
  } else if (latestClose >= shortMid) {
    structureScore += 5;
  }

  // === 維度四：動能點火與站穩關鍵梯位 (ignitionScore, 0~15) ===
  let ignitionScore = 0;
  let hasRecentBreakoutBar = false;
  let hasModerateMomentumBar = false;
  for (let i = Math.max(1, n - 5); i < n; i++) {
    const prevC = candles[i - 1].close;
    const g = prevC > 0 ? ((candles[i].close - prevC) / prevC) * 100 : 0;
    const vr = avgVol20 > 0 ? (candles[i].volume || 0) / avgVol20 : 0;
    if (g >= 3.0 && vr >= 1.25) hasRecentBreakoutBar = true;
    else if (g >= 2.0 && vr >= 1.1) hasModerateMomentumBar = true;
  }
  if (hasRecentBreakoutBar) {
    ignitionScore += 9;
    tags.push('帶量長紅點火');
  } else if (hasModerateMomentumBar) {
    ignitionScore += 5;
  }

  if (latestClose >= longUpper) ignitionScore += 6;
  else if (latestClose >= shortUpper) ignitionScore += 4;
  else if (latestClose >= shortLower) ignitionScore += 2;

  return {
    flushScore,
    structureScore,
    ignitionScore,
    drawdown60Pct,
    minRsi20,
    hasRecentTdLow,
    volRatio5v20,
    low25Price: round(low25, 2),
    tags: tags.slice(0, 4),
  };
}

  const totalBuy = maBuy + oscBuy;
  const totalSell = maSell + oscSell;
  const totalNeutral = oscNeutral;
  const totalSignals = totalBuy + totalSell + totalNeutral;

  const maRating = scoreToRating(maBuy, maSell, maBuy + maSell);
  const oscRating = scoreToRating(oscBuy, oscSell, oscBuy + oscSell + oscNeutral);
  const overallRating = scoreToRating(totalBuy, totalSell, totalSignals);

  const prevCandle = candles[candles.length - 2] || candles[candles.length - 1];
  const reversalTech = computeReversalTechMetrics(candles, nxRibbon, tdSequential);

  return {
    overall: {
      ...overallRating,
      buy: totalBuy,
      neutral: totalNeutral,
      sell: totalSell,
    },
    movingAveragesSummary: {
      ...maRating,
      buy: maBuy,
      sell: maSell,
    },
    oscillatorsSummary: {
      ...oscRating,
      buy: oscBuy,
      neutral: oscNeutral,
      sell: oscSell,
    },
    movingAverages,
    oscillators,
    pivots: computePivots(prevCandle),
    bollinger,
    tdSequential,
    ichimoku,
    emaRibbon,
    vegasTunnel,
    supertrend,
    nxRibbon,
    reversalTech,
  };
}
