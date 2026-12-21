import type { Lab } from "./color";

export function ita(lab: Lab): number {
  return (Math.atan2(lab.L - 50, lab.b) * 180) / Math.PI;
}

/** ITA of the lit skin: 75th percentile of per-pixel ITA. Shadows are lighting, not skin tone; under hard side light
 *  the median swung 13° between two renders of the same face while p75 moved under 3°. */
export function litIta(samples: Lab[]): number {
  const v = samples.map(ita).filter(Number.isFinite).sort((p, q) => p - q);
  return v[Math.floor(v.length * 0.75)];
}

function median(v: number[]): number {
  const s = [...v].sort((p, q) => p - q), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function medianLab(samples: Lab[]): Lab {
  if (!samples.length) return { L: NaN, a: NaN, b: NaN };
  return {
    L: median(samples.map((s) => s.L)),
    a: median(samples.map((s) => s.a)),
    b: median(samples.map((s) => s.b)),
  };
}
