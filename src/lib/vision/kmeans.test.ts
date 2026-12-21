import { describe, expect, it } from "vitest";
import { kmeansLab, mulberry32, paletteDistance } from "./kmeans";

const A = { L: 30, a: 10, b: 10 }, B = { L: 80, a: -20, b: 40 };
function samples() {
  const r = mulberry32(7), out = [];
  for (let i = 0; i < 1000; i++) {
    const c = i < 700 ? A : B;
    out.push({ L: c.L + (r() - 0.5), a: c.a + (r() - 0.5), b: c.b + (r() - 0.5) });
  }
  return out;
}

describe("kmeans", () => {
  it("deterministic", () => expect(kmeansLab(samples(), 2, 5)).toEqual(kmeansLab(samples(), 2, 5)));
  it("finds two colours", () => {
    const c = kmeansLab(samples(), 2);
    expect(c).toHaveLength(2);
    expect(c[0].weight).toBeCloseTo(0.7, 2);
    expect(c[1].weight).toBeCloseTo(0.3, 2);
    expect(Math.abs(c[0].L - A.L)).toBeLessThan(1);
    expect(Math.abs(c[1].L - B.L)).toBeLessThan(1);
    expect(c[0].weight + c[1].weight).toBeCloseTo(1, 9);
  });
  it("fewer samples than k", () => expect(kmeansLab([A, B], 5).length).toBeLessThanOrEqual(2));
  it("subsamples", () => expect(kmeansLab(samples(), 2, 1, 10, 100)).toHaveLength(2));
  it("paletteDistance", () => {
    const p = kmeansLab(samples(), 2);
    expect(paletteDistance(p, p)).toBeCloseTo(0, 6);
    expect(paletteDistance(p, [])).toBeNaN();
    expect(paletteDistance(p, [{ ...B, weight: 1 }])).toBeGreaterThan(1);
  });
});
