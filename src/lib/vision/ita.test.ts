import { describe, expect, it } from "vitest";
import { ita, litIta, medianLab } from "./ita";

describe("ita", () => {
  it("L=50 -> 0", () => expect(ita({ L: 50, a: 0, b: 15 })).toBeCloseTo(0, 6));
  it("L=70,b=15 -> 53.13", () => expect(Math.abs(ita({ L: 70, a: 0, b: 15 }) - 53.13)).toBeLessThan(0.01));
  it("lighter -> larger", () => expect(ita({ L: 80, a: 0, b: 15 })).toBeGreaterThan(ita({ L: 60, a: 0, b: 15 })));
  it("medianLab", () => {
    expect(medianLab([{ L: 1, a: 5, b: 0 }, { L: 9, a: 1, b: 0 }, { L: 3, a: 2, b: 0 }])).toEqual({ L: 3, a: 2, b: 0 });
    expect(medianLab([]).L).toBeNaN();
  });
});

describe("litIta", () => {
  it("ignores a growing shadowed share of the same skin", () => {
    const lit = Array.from({ length: 60 }, () => ({ L: 68, a: 12, b: 16 }));
    const shade = (n: number) => Array.from({ length: n }, () => ({ L: 35, a: 10, b: 18 }));
    const a = litIta([...lit, ...shade(20)]), b = litIta([...lit, ...shade(40)]);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
    expect(Math.abs(a - ita({ L: 68, a: 12, b: 16 }))).toBeLessThan(0.01);
  });
});
