export function rowRunWidth(mask: Uint8Array, w: number, h: number, row: number, centerX: number): number {
  const e = rowRun(mask, w, h, row, centerX);
  return e ? e[1] - e[0] + 1 : 0;
}

/** [left, right] of the mask run through (centerX, row), or null. */
export function rowRun(mask: Uint8Array, w: number, h: number, row: number, centerX: number): [number, number] | null {
  const y = Math.min(Math.max(Math.round(row), 0), h - 1);
  let x = Math.min(Math.max(Math.round(centerX), 0), w - 1);
  const at = (c: number) => mask[y * w + c] !== 0;
  if (!at(x)) {
    const max = Math.floor(0.05 * w);
    let found = -1;
    for (let d = 1; d <= max && found < 0; d++) {
      if (x - d >= 0 && at(x - d)) found = x - d;
      else if (x + d < w && at(x + d)) found = x + d;
    }
    if (found < 0) return null;
    x = found;
  }
  let l = x, r = x;
  while (l > 0 && at(l - 1)) l--;
  while (r < w - 1 && at(r + 1)) r++;
  return [l, r];
}

export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
      sum += v; sq += v * v; n++;
    }
  }
  if (!n) return 0;
  const m = sum / n;
  return Math.max(0, sq / n - m * m);
}

type WS = { width: number; shoulder: number };
export function narrowingRatio(input: WS, result: WS): number {
  if (!(input.width > 0 && input.shoulder > 0 && result.width > 0 && result.shoulder > 0)) return NaN;
  return result.width / result.shoulder / (input.width / input.shoulder);
}
