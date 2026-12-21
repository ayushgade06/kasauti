import { ciede2000, type Lab } from "./color";

export type Cluster = Lab & { weight: number };

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const d2 = (p: Lab, q: Lab) => (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;

export function kmeansLab(samples: Lab[], k: number, seed = 42, iters = 10, maxSamples = 20000): Cluster[] {
  const rnd = mulberry32(seed);
  let s = samples;
  if (s.length > maxSamples) {
    // partial Fisher-Yates with the seeded PRNG
    const idx = Int32Array.from({ length: s.length }, (_, i) => i);
    const out: Lab[] = [];
    for (let i = 0; i < maxSamples; i++) {
      const j = i + Math.floor(rnd() * (idx.length - i));
      [idx[i], idx[j]] = [idx[j], idx[i]];
      out.push(s[idx[i]]);
    }
    s = out;
  }
  const n = s.length;
  if (!n || k < 1) return [];
  k = Math.min(k, n);
  // k-means++ init
  const cent: Lab[] = [s[Math.floor(rnd() * n)]];
  const dist = new Float64Array(n).fill(Infinity);
  while (cent.length < k) {
    const last = cent[cent.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      dist[i] = Math.min(dist[i], d2(s[i], last));
      sum += dist[i];
    }
    if (sum === 0) break;
    let r = rnd() * sum, pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= dist[i];
      if (r <= 0) { pick = i; break; }
    }
    cent.push(s[pick]);
  }
  const kk = cent.length;
  const assign = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < kk; c++) {
        const d = d2(s[i], cent[c]);
        if (d < bd) { bd = d; best = c; }
      }
      assign[i] = best;
    }
    const sums = Array.from({ length: kk }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const t = sums[assign[i]];
      t[0] += s[i].L; t[1] += s[i].a; t[2] += s[i].b; t[3]++;
    }
    let moved = false;
    for (let c = 0; c < kk; c++) {
      const t = sums[c];
      if (!t[3]) continue;
      const m = { L: t[0] / t[3], a: t[1] / t[3], b: t[2] / t[3] };
      if (d2(m, cent[c]) > 1e-12) moved = true;
      cent[c] = m;
    }
    if (!moved) break;
  }
  const counts = new Array<number>(kk).fill(0);
  for (let i = 0; i < n; i++) counts[assign[i]]++;
  return cent
    .map((c, i) => ({ ...c, weight: counts[i] / n }))
    .filter((c) => c.weight > 0)
    .sort((p, q) => q.weight - p.weight);
}

export function paletteDistance(product: Cluster[], result: Cluster[], kL = 2, minWeight = 0.15): number {
  if (!result.length) return NaN;
  if (!product.length) return NaN;
  let use = product.filter((c) => c.weight >= minWeight);
  if (!use.length) use = [product.reduce((p, q) => (q.weight > p.weight ? q : p))];
  let num = 0, den = 0;
  for (const p of use) {
    let m = Infinity;
    for (const r of result) m = Math.min(m, ciede2000(p, r, kL));
    num += p.weight * m;
    den += p.weight;
  }
  return num / den;
}
