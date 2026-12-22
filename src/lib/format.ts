export function formatPrice(val: number | null | undefined, currency?: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const digits = val >= 1000 ? 2 : val < 10 ? 3 : 2;
  const formatted = val.toLocaleString('zh-TW', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'TWD') return `NT$${formatted}`;
  return formatted;
}

export function formatRawNumber(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toLocaleString('zh-TW', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatSigned(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toLocaleString('zh-TW', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatVolume(vol: number | null | undefined): string {
  if (!vol || Number.isNaN(vol)) return '—';
  if (vol >= 1e8) return `${(vol / 1e8).toFixed(2)} 億`;
  if (vol >= 1e4) return `${(vol / 1e4).toFixed(1)} 萬`;
  return vol.toLocaleString('zh-TW');
}

export function getMoveTextClass(change: number, redUp: boolean): string {
  if (change > 0) return redUp ? 'text-rose-400' : 'text-emerald-400';
  if (change < 0) return redUp ? 'text-emerald-400' : 'text-rose-400';
  return 'text-slate-400';
}

export function getMoveBadgeClass(change: number, redUp: boolean): string {
  if (change > 0) {
    return redUp
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (change < 0) {
    return redUp
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
  return 'bg-slate-800 text-slate-300 border-slate-700';
}

export function getRatingBadgeClass(code: string, redUp: boolean): string {
  const isBull = code === 'strong_buy' || code === 'buy';
  const isBear = code === 'strong_sell' || code === 'sell';
  if (isBull) {
    return redUp
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (isBear) {
    return redUp
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/35';
  }
  return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
}

export function getDisplayCode(symbol: string): string {
  return symbol.includes(':') ? symbol.split(':', 2)[1] : symbol;
}

export function formatTaipeiTime(isoString?: string): string {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleString('zh-TW', {
      timeZone: 'Asia/Taipei',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return isoString;
  }
}

/** 格式化 K 線時間：日／週線回傳 YYYY-MM-DD；分 K（交易所當地 Unix 秒）回傳 MM/DD HH:mm */
export function formatCandleTime(time?: string | number): string {
  if (time === undefined || time === null) return '—';
  if (typeof time === 'string') return time;
  const d = new Date(time * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}
