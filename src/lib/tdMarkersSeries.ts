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

export interface TdMarkerDatum extends CustomData<Time> {
  type: 'up' | 'down';
  count: number;
  high: number;
  low: number;
}

export interface TdMarkersOptions extends CustomSeriesOptions {
  upColor: string;
  downColor: string;
  nineColor: string;
  nineBg: string;
}

class TdMarkersRenderer implements ICustomSeriesPaneRenderer {
  private _data: PaneRendererCustomData<Time, TdMarkerDatum> | null = null;
  private _options: TdMarkersOptions | null = null;

  update(data: PaneRendererCustomData<Time, TdMarkerDatum>, options: TdMarkersOptions) {
    this._data = data;
    this._options = options;
  }

  draw(target: any, priceConverter: PriceToCoordinateConverter) {
    if (!this._data || !this._options || !this._data.visibleRange) return;
    const { bars, visibleRange } = this._data;
    const opts = this._options;
    if (bars.length === 0) return;

    const from = Math.max(0, visibleRange.from - 1);
    const to = Math.min(bars.length - 1, visibleRange.to + 1);

    target.useBitmapCoordinateSpace((scope: any) => {
      const ctx: CanvasRenderingContext2D = scope.context;
      const hRatio: number = scope.horizontalPixelRatio;
      const vRatio: number = scope.verticalPixelRatio;
      const bitmapHeight: number = scope.bitmapSize.height;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = from; i <= to; i++) {
        const bar = bars[i];
        const d = bar.originalData as TdMarkerDatum | undefined;
        if (!d || typeof d.count !== 'number') continue;

        const isUp = d.type === 'up';
        const anchorPrice = isUp ? d.high : d.low;
        const rawY = priceConverter(anchorPrice);
        if (rawY === null) continue;

        const x = bar.x * hRatio;
        const offsetPx = (d.count === 9 ? 15 : 11) * vRatio;
        let y = isUp ? rawY * vRatio - offsetPx : rawY * vRatio + offsetPx;
        const minY = 12 * vRatio;
        const maxY = bitmapHeight - 12 * vRatio;
        if (y < minY) y = minY;
        if (y > maxY) y = maxY;

        const label = String(d.count);

        if (d.count === 9) {
          // Highlighted pill badge for completed 9 (moomoo purple accent)
          const fontSize = Math.round(11.5 * vRatio);
          ctx.font = `800 ${fontSize}px "JetBrains Mono", system-ui, sans-serif`;
          const boxW = 16 * hRatio;
          const boxH = 16 * vRatio;
          const radius = 4 * vRatio;
          const bx = x - boxW / 2;
          const by = y - boxH / 2;

          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, radius);
          ctx.fillStyle = opts.nineBg;
          ctx.fill();
          ctx.strokeStyle = opts.nineColor;
          ctx.lineWidth = 1.2 * vRatio;
          ctx.stroke();

          ctx.fillStyle = opts.nineColor;
          ctx.fillText(label, x, y + 0.5 * vRatio);
        } else {
          // Clean dot-free floating number directly above/below candle
          const fontSize = Math.round(10.5 * vRatio);
          ctx.font = `700 ${fontSize}px "JetBrains Mono", system-ui, sans-serif`;

          // Subtle dark halo for crisp contrast over grid/MA lines
          ctx.lineWidth = 2.6 * vRatio;
          ctx.strokeStyle = 'rgba(11, 17, 32, 0.88)';
          ctx.strokeText(label, x, y);

          ctx.fillStyle = isUp ? opts.upColor : opts.downColor;
          ctx.fillText(label, x, y);
        }
      }

      ctx.restore();
    });
  }
}

export class TdMarkersSeries
  implements ICustomSeriesPaneView<Time, TdMarkerDatum, TdMarkersOptions>
{
  private _renderer = new TdMarkersRenderer();

  renderer(): ICustomSeriesPaneRenderer {
    return this._renderer;
  }

  update(data: PaneRendererCustomData<Time, TdMarkerDatum>, seriesOptions: TdMarkersOptions) {
    this._renderer.update(data, seriesOptions);
  }

  priceValueBuilder(plotRow: TdMarkerDatum): CustomSeriesPricePlotValues {
    return [plotRow.high, plotRow.low, plotRow.type === 'up' ? plotRow.high : plotRow.low];
  }

  isWhitespace(
    data: TdMarkerDatum | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time> {
    const d = data as Partial<TdMarkerDatum>;
    return typeof d.count !== 'number';
  }

  defaultOptions(): TdMarkersOptions {
    return {
      ...customSeriesDefaultOptions,
      upColor: '#fb7185', // 橘紅（上漲 1–8）
      downColor: '#2dd4bf', // 青綠（下跌 1–8，對齊 moomoo）
      nineColor: '#e879f9', // 亮紫（關鍵第 9 轉）
      nineBg: 'rgba(168, 85, 247, 0.28)',
      priceLineVisible: false,
      lastValueVisible: false,
    };
  }
}
