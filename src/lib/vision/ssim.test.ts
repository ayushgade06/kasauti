import { describe, expect, it } from "vitest";
import { mulberry32 } from "./kmeans";
import { resizeGrayNearest, ssim, toGray } from "./ssim";

const W = 64, H = 64;
const noise = () => { const r = mulberry32(3); return Float32Array.from({ length: W * H }, () => r() * 255); };

describe("ssim", () => {
  it("identical -> 1", () => { const a = noise(); expect(ssim(a, a, W, H)).toBeCloseTo(1, 9); });
  it("inverted -> < 0.1", () => {
    const a = noise();
    expect(ssim(a, a.map((v) => 255 - v), W, H)).toBeLessThan(0.1);
  });
  it("toGray", () => expect(toGray(new Uint8Array([255, 255, 255, 255]), 1, 1)[0]).toBeCloseTo(255, 3));
  it("resize", () => {
    const up = resizeGrayNearest(new Float32Array([0, 100, 0, 100]), 2, 2, 4, 4);
    expect(up).toHaveLength(16);
    expect(up[0]).toBe(0);
    expect(up[3]).toBe(100);
    expect(resizeGrayNearest(noise(), W, H, W, H)).toEqual(noise());
  });
});
