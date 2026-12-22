import {
  customSeriesDefaultOptions,
  type CustomData,
  type CustomSeriesOptions,
  type CustomSeriesPricePlotValues,
  type CustomSeriesWhitespaceData,
  type ICustomSeriesPaneRenderer,
  type ICustomSeriesPaneView,
  type PaneRendererCustomData,
  type PriceToCoordinateConverter,
  type Time,
} from 'lightweight-charts';

export interface BandCloudPoint extends CustomData<Time> {
  upper: number;
  lower: number;
  /** Optional trend direction (+1 bullish / -1 bearish). Defaults to upper >= lower */
  dir?: 1 | -1;
}

export interface BandCloudOptions extends CustomSeriesOptions {
  positiveFill: string;
  negativeFill: string;
  positiveStroke: string;
  negativeStroke: string;
  strokeWidth: number;
  dashed: boolean;
  /** When true, break fill and stroke whenever dir flips (ideal for Supertrend) */
  breakOnFlip: boolean;
  /** 'both' draws upper & lower strokes; 'lowerOnly' strokes only the lower value (Supertrend stop line) */
  strokeMode: 'both' | 'lowerOnly';
  /** 'cloud' fills continuous band; 'ladder' adds vertical STICKLINE-style rungs on positive segments */
  fillStyle?: 'cloud' | 'ladder';
  /** Optional vertical rung color when fillStyle is 'ladder' */
  ladderColor?: string;
}

class BandCloudRenderer implements ICustomSeriesPaneRenderer {
  private _data: PaneRendererCustomData<Time, BandCloudPoint> | null = null;
  private _options: BandCloudOptions | null = null;

  update(data: PaneRendererCustomData<Time, BandCloudPoint>, options: BandCloudOptions) {
    this._data = data;
    this._options = options;
  }

  draw(target: any, priceConverter: PriceToCoordinateConverter) {
    if (!this._data || !this._options || !this._data.visibleRange) return;
    const { bars, visibleRange } = this._data;
    const opts = this._options;
    if (bars.length < 2) return;

    const from = Math.max(0, visibleRange.from - 1);
    const to = Math.min(bars.length - 1, visibleRange.to + 1);

    target.useBitmapCoordinateSpace((scope: any) => {
      const ctx: CanvasRenderingContext2D = scope.context;
      const hRatio: number = scope.horizontalPixelRatio;
      const vRatio: number = scope.verticalPixelRatio;

      ctx.save();

      for (let i = from + 1; i <= to; i++) {
        const prev = bars[i - 1];
        const curr = bars[i];
        const pData = prev.originalData as BandCloudPoint | undefined;
        const cData = curr.originalData as BandCloudPoint | undefined;
        if (
          !pData ||
          !cData ||
          typeof pData.upper !== 'number' ||
          typeof pData.lower !== 'number' ||
          typeof cData.upper !== 'number' ||
          typeof cData.lower !== 'number'
        ) {
          continue;
        }

        const pDir = pData.dir ?? (pData.upper >= pData.lower ? 1 : -1);
        const cDir = cData.dir ?? (cData.upper >= cData.lower ? 1 : -1);
        if (opts.breakOnFlip && pDir !== cDir) {
          continue;
        }

        const yPUpper = priceConverter(pData.upper);
        const yPLower = priceConverter(pData.lower);
        const yCUpper = priceConverter(cData.upper);
        const yCLower = priceConverter(cData.lower);
        if (yPUpper === null || yPLower === null || yCUpper === null || yCLower === null) {
          continue;
        }

        const x0 = prev.x * hRatio;
        const x1 = curr.x * hRatio;
        const u0 = yPUpper * vRatio;
        const l0 = yPLower * vRatio;
        const u1 = yCUpper * vRatio;
        const l1 = yCLower * vRatio;

        const isPos = cDir === 1;
        const fill = isPos ? opts.positiveFill : opts.negativeFill;
        const stroke = isPos ? opts.positiveStroke : opts.negativeStroke;

        // Fill polygon between previous and current bar
        if (fill && fill !== 'transparent' && fill !== 'rgba(0, 0, 0, 0)') {
          ctx.beginPath();
          ctx.moveTo(x0, u0);
          ctx.lineTo(x1, u1);
          ctx.lineTo(x1, l1);
          ctx.lineTo(x0, l0);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        }

        // Optional STICKLINE-style vertical ladder rungs (e.g. NX 黃藍梯子)
        if (opts.fillStyle === 'ladder') {
          const rungColor = opts.ladderColor || opts.positiveStroke;
          const rungWidth = Math.max(1 * hRatio, Math.min(3.5 * hRatio, Math.abs(x1 - x0) * 0.42));
          ctx.setLineDash([]);
          ctx.strokeStyle = rungColor;
          ctx.lineWidth = rungWidth;

          if (i === from + 1 && pDir === 1) {
            ctx.beginPath();
            ctx.moveTo(x0, u0);
            ctx.lineTo(x0, l0);
            ctx.stroke();
          }
          if (cDir === 1) {
            ctx.beginPath();
            ctx.moveTo(x1, u1);
            ctx.lineTo(x1, l1);
            ctx.stroke();
          }
        }

        // Draw boundary strokes
        if (opts.strokeWidth > 0 && stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = opts.strokeWidth * vRatio;
          ctx.setLineDash(opts.dashed ? [4 * hRatio, 3 * hRatio] : []);

          if (opts.strokeMode === 'both') {
            ctx.beginPath();
            ctx.moveTo(x0, u0);
            ctx.lineTo(x1, u1);
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.moveTo(x0, l0);
          ctx.lineTo(x1, l1);
          ctx.stroke();
        }
      }

      ctx.restore();
    });
  }
}

export class BandCloudSeries
  implements ICustomSeriesPaneView<Time, BandCloudPoint, BandCloudOptions>
{
  private _renderer = new BandCloudRenderer();

  renderer(): ICustomSeriesPaneRenderer {
    return this._renderer;
  }

  update(data: PaneRendererCustomData<Time, BandCloudPoint>, seriesOptions: BandCloudOptions) {
    this._renderer.update(data, seriesOptions);
  }

  priceValueBuilder(plotRow: BandCloudPoint): CustomSeriesPricePlotValues {
    return [plotRow.upper, plotRow.lower, plotRow.lower];
  }

  isWhitespace(
    data: BandCloudPoint | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time> {
    const d = data as Partial<BandCloudPoint>;
    return typeof d.upper !== 'number' || typeof d.lower !== 'number';
  }

  defaultOptions(): BandCloudOptions {
    return {
      ...customSeriesDefaultOptions,
      positiveFill: 'rgba(16, 185, 129, 0.18)',
      negativeFill: 'rgba(244, 63, 94, 0.18)',
      positiveStroke: 'rgba(52, 211, 153, 0.7)',
      negativeStroke: 'rgba(251, 113, 133, 0.7)',
      strokeWidth: 1.2,
      dashed: false,
      breakOnFlip: false,
      strokeMode: 'both',
      fillStyle: 'cloud',
      ladderColor: '',
      priceLineVisible: false,
      lastValueVisible: false,
    };
  }
}
