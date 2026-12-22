export interface ChartPreferences {
  rangeKey: string;
  showIchimoku: boolean;
  showEmaRibbon: boolean;
  showVegas: boolean;
  showSupertrend: boolean;
  showNxRibbon: boolean;
  showBollinger: boolean;
  showTd9: boolean;
  tdDisplayMode: 'moomoo' | 'all';
  selectedMAs: Record<number, boolean>;
  chartMode: 'native' | 'tv';
}

const STORAGE_KEY = 'investing_twus_chart_prefs_v1';

export const DEFAULT_CHART_PREFS: ChartPreferences = {
  rangeKey: '1y',
  showIchimoku: false,
  showEmaRibbon: false,
  showVegas: false,
  showSupertrend: false,
  showNxRibbon: false,
  showBollinger: true,
  showTd9: true,
  tdDisplayMode: 'moomoo',
  selectedMAs: {
    10: false,
    20: false,
    30: false,
    60: true,
    120: false,
  },
  chartMode: 'native',
};

const VALID_RANGES = new Set([
  '30s',
  '1min',
  '2min',
  '3min',
  '5m',
  '10m',
  '15m',
  '30m',
  '1h',
  '1m',
  '3m',
  '6m',
  '1y',
  '3y',
  '2y',
]);

export function loadChartPreferences(): ChartPreferences {
  if (typeof window === 'undefined') return DEFAULT_CHART_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHART_PREFS;
    const parsed = JSON.parse(raw) as Partial<ChartPreferences>;
    return {
      rangeKey:
        typeof parsed.rangeKey === 'string' && VALID_RANGES.has(parsed.rangeKey)
          ? parsed.rangeKey
          : DEFAULT_CHART_PREFS.rangeKey,
      showIchimoku:
        typeof parsed.showIchimoku === 'boolean'
          ? parsed.showIchimoku
          : DEFAULT_CHART_PREFS.showIchimoku,
      showEmaRibbon:
        typeof parsed.showEmaRibbon === 'boolean'
          ? parsed.showEmaRibbon
          : DEFAULT_CHART_PREFS.showEmaRibbon,
      showVegas:
        typeof parsed.showVegas === 'boolean' ? parsed.showVegas : DEFAULT_CHART_PREFS.showVegas,
      showSupertrend:
        typeof parsed.showSupertrend === 'boolean'
          ? parsed.showSupertrend
          : DEFAULT_CHART_PREFS.showSupertrend,
      showNxRibbon:
        typeof parsed.showNxRibbon === 'boolean'
          ? parsed.showNxRibbon
          : DEFAULT_CHART_PREFS.showNxRibbon,
      showBollinger:
        typeof parsed.showBollinger === 'boolean'
          ? parsed.showBollinger
          : DEFAULT_CHART_PREFS.showBollinger,
      showTd9: typeof parsed.showTd9 === 'boolean' ? parsed.showTd9 : DEFAULT_CHART_PREFS.showTd9,
      tdDisplayMode: parsed.tdDisplayMode === 'all' ? 'all' : 'moomoo',
      selectedMAs: {
        ...DEFAULT_CHART_PREFS.selectedMAs,
        ...(parsed.selectedMAs && typeof parsed.selectedMAs === 'object' ? parsed.selectedMAs : {}),
      },
      chartMode: parsed.chartMode === 'tv' ? 'tv' : 'native',
    };
  } catch {
    return DEFAULT_CHART_PREFS;
  }
}

export function saveChartPreferences(patch: Partial<ChartPreferences>): ChartPreferences {
  const merged: ChartPreferences = {
    ...loadChartPreferences(),
    ...patch,
    selectedMAs: patch.selectedMAs
      ? { ...loadChartPreferences().selectedMAs, ...patch.selectedMAs }
      : loadChartPreferences().selectedMAs,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
  return merged;
}
