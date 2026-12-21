import { describe, expect, it } from "vitest";
import { laplacianVariance, narrowingRatio, rowRunWidth } from "./geometry";
import { mulberry32 } from "./kmeans";

function rect(w: number, h: number, x0: number, x1: number) {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = x0; x < x1; x++) m[y * w + x] = 1;
  return m;
}

describe("rowRunWidth", () => {
  const m = rect(100, 10, 30, 60);
  it("centred", () => expect(rowRunWidth(m, 100, 10, 5, 45)).toBe(30));
  it("off-centre search within 5%", () => expect(rowRunWidth(m, 100, 10, 5, 64)).toBe(30));
  it("too far", () => expect(rowRunWidth(m, 100, 10, 5, 80)).toBe(0));
  it("clamps", () => expect(rowRunWidth(m, 100, 10, 99, 45)).toBe(30));
  it("edge run", () => expect(rowRunWidth(rect(100, 4, 0, 20), 100, 4, 1, -5)).toBe(20));
});

describe("narrowingRatio", () => {
  it("ratio", () => expect(narrowingRatio({ width: 50, shoulder: 100 }, { width: 40, shoulder: 100 })).toBeCloseTo(0.8));
  it("NaN", () => expect(narrowingRatio({ width: 0, shoulder: 100 }, { width: 1, shoulder: 1 })).toBeNaN());
});

describe("laplacianVariance", () => {
  it("flat = 0", () => expect(laplacianVariance(new Float32Array(100).fill(7), 10, 10)).toBe(0));
  it("noise > 0", () => {
    const r = mulberry32(1);
    expect(laplacianVariance(Float32Array.from({ length: 400 }, () => r() * 255), 20, 20)).toBeGreaterThan(0);
  });
});
