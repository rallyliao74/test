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
    };
  }

  const closes = candles.map((c) => c.close);
  const latestClose = closes[closes.length - 1];

  // 1. Moving Averages (SMA + EMA: 5, 10, 20, 50, 100, 200)
  const maPeriods = [5, 10, 20, 50, 100, 200];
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

  // 2. Oscillators / Technical Indicators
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

  const totalBuy = maBuy + oscBuy;
  const totalSell = maSell + oscSell;
  const totalNeutral = oscNeutral;
  const totalSignals = totalBuy + totalSell + totalNeutral;

  const maRating = scoreToRating(maBuy, maSell, maBuy + maSell);
  const oscRating = scoreToRating(oscBuy, oscSell, oscBuy + oscSell + oscNeutral);
  const overallRating = scoreToRating(totalBuy, totalSell, totalSignals);

  const prevCandle = candles[candles.length - 2] || candles[candles.length - 1];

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
  };
}
