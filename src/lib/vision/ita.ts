import type { Lab } from "./color";

export function ita(lab: Lab): number {
  return (Math.atan2(lab.L - 50, lab.b) * 180) / Math.PI;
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
