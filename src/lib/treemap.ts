/**
 * Squarified Treemap 演算法（純 TypeScript、無額外依賴）
 * 用於 Moomoo 風格「板塊熱力圖」與「成分股熱力圖」：
 * 依照每個區塊的權重（總市值或成交額）自動排版，保持各色塊長寬比最均衡易讀。
 */

export interface TreemapInput<T> {
  id: string;
  weight: number;
  data: T;
}

export interface TreemapRect<T> {
  id: string;
  x: number; // 百分比 0..100
  y: number; // 百分比 0..100
  w: number; // 百分比 0..100
  h: number; // 百分比 0..100
  weight: number;
  data: T;
}

function worstAspectRatio(rowWeights: number[], sideLen: number): number {
  if (rowWeights.length === 0 || sideLen <= 0) return Infinity;
  const sum = rowWeights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return Infinity;
  const maxW = Math.max(...rowWeights);
  const minW = Math.min(...rowWeights);
  const s2 = sideLen * sideLen;
  const sum2 = sum * sum;
  return Math.max((s2 * maxW) / sum2, sum2 / (s2 * minW));
}

export function computeSquarifiedTreemap<T>(
  items: TreemapInput<T>[],
  aspectRatio = 1.65
): TreemapRect<T>[] {
  const valid = items
    .map((it) => ({ ...it, weight: Math.max(0.001, Number.isFinite(it.weight) ? it.weight : 0.001) }))
    .sort((a, b) => b.weight - a.weight);

  if (valid.length === 0) return [];

  const totalWeight = valid.reduce((acc, it) => acc + it.weight, 0);
  const boxW = 100 * aspectRatio;
  const boxH = 100;
  const totalArea = boxW * boxH;

  const scaled = valid.map((it) => ({
    ...it,
    area: (it.weight / totalWeight) * totalArea,
  }));

  const rects: TreemapRect<T>[] = [];
  let x = 0;
  let y = 0;
  let w = boxW;
  let h = boxH;
  let idx = 0;

  while (idx < scaled.length) {
    const horizontal = w >= h;
    const side = horizontal ? h : w;
    const row: typeof scaled = [];
    const rowAreas: number[] = [];

    while (idx < scaled.length) {
      const next = scaled[idx];
      const candidateAreas = [...rowAreas, next.area];
      if (
        row.length === 0 ||
        worstAspectRatio(candidateAreas, side) <= worstAspectRatio(rowAreas, side)
      ) {
        row.push(next);
        rowAreas.push(next.area);
        idx += 1;
      } else {
        break;
      }
    }

    const rowSum = rowAreas.reduce((a, b) => a + b, 0);
    if (horizontal) {
      const colW = side > 0 ? rowSum / side : 0;
      let curY = y;
      for (const item of row) {
        const itemH = colW > 0 ? item.area / colW : 0;
        rects.push({
          id: item.id,
          x: (x / boxW) * 100,
          y: (curY / boxH) * 100,
          w: (colW / boxW) * 100,
          h: (itemH / boxH) * 100,
          weight: item.weight,
          data: item.data,
        });
        curY += itemH;
      }
      x += colW;
      w = Math.max(0, w - colW);
    } else {
      const rowH = side > 0 ? rowSum / side : 0;
      let curX = x;
      for (const item of row) {
        const itemW = rowH > 0 ? item.area / rowH : 0;
        rects.push({
          id: item.id,
          x: (curX / boxW) * 100,
          y: (y / boxH) * 100,
          w: (itemW / boxW) * 100,
          h: (rowH / boxH) * 100,
          weight: item.weight,
          data: item.data,
        });
        curX += itemW;
      }
      y += rowH;
      h = Math.max(0, h - rowH);
    }
  }

  return rects;
}

/**
 * 依據漲跌幅與台美色系偏好回傳 Moomoo 風格熱力圖色塊背景與邊框色
 */
export function getHeatmapTileStyle(changePct: number, redUp: boolean): {
  bg: string;
  border: string;
  text: string;
} {
  const abs = Math.abs(changePct || 0);
  if (abs < 0.08) {
    return { bg: '#334155', border: '#475569', text: '#f8fafc' }; // 持平灰
  }
  const isUp = changePct > 0;
  const useRed = redUp ? isUp : !isUp;

  if (useRed) {
    if (abs >= 4.0) return { bg: '#b91c1c', border: '#ef4444', text: '#ffffff' };
    if (abs >= 2.0) return { bg: '#991b1b', border: '#dc2626', text: '#ffffff' };
    if (abs >= 0.8) return { bg: '#7f1d1d', border: '#b91c1c', text: '#fee2e2' };
    return { bg: '#5c1c24', border: '#881337', text: '#fecdd3' };
  } else {
    if (abs >= 4.0) return { bg: '#047857', border: '#10b981', text: '#ffffff' };
    if (abs >= 2.0) return { bg: '#065f46', border: '#059669', text: '#ffffff' };
    if (abs >= 0.8) return { bg: '#064e3b', border: '#047857', text: '#d1fae5' };
    return { bg: '#133c34', border: '#115e59', text: '#a7f3d0' };
  }
}
