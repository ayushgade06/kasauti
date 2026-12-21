import { describe, expect, it } from "vitest";
import { bodyStreak, certify, colourStreak, computeStreaks, culturalStreak, detailsStreak, faceStreak, lengthStreak, readiness, skinStreak, verdict } from "./verdict";
import type { CheckCv, GarmentCard, Streaks, Verification, Streak } from "./types";

export const card: GarmentCard = {
  garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"],
  primary_colours: [{ name: "maroon", approx_hex: "#7a1f2b" }], fabric_guess: "silk", length: "floor", sleeve: "three_quarter",
  neckline: "round", closure: "hooks", fit: "flared", key_details: [{ name: "zari embroidery", location: "blouse" }], notes: "",
};
export const cv: CheckCv = { colourDE: 5, itaIn: 30, itaOut: 31, dITA: 1, waistRatio: 1, hipRatio: 1.1, ssim: 0.9, resultPalette: null, resultBox: null, cvMs: 400 };
export const vlm: Verification = {
  length: { expected: "floor", observed: "floor", confidence: "high" },
  sleeve: { expected: "three_quarter", observed: "three_quarter", confidence: "high" },
  components: [{ name: "dupatta", status: "present" }], key_details: [{ name: "zari embroidery", status: "present" }],
  closure: { expected: "hooks", observed: "closed" }, person_details: [{ type: "bindi", location: "forehead", in_result: "kept" }], artifacts: [], summary: "ok",
};

describe("streak thresholds", () => {
  it.each([[5, "pass"], [8, "pass"], [8.01, "warn"], [14, "warn"], [14.5, "fail"], [null, "unknown"]] as const)("colour ΔE %s → %s", (de, st) => {
    expect(colourStreak({ ...cv, colourDE: de }).status).toBe(st);
  });
  it.each([[0, "pass"], [5, "pass"], [-5, "pass"], [7, "warn"], [-10, "warn"], [12, "fail"], [-12, "fail"], [null, "unknown"]] as const)("skin ΔITA %s → %s", (d, st) => {
    expect(skinStreak({ ...cv, dITA: d }).status).toBe(st);
  });
  it("skin reports direction", () => {
    expect(skinStreak({ ...cv, dITA: 12 }).detail).toMatch(/lighter/);
    expect(skinStreak({ ...cv, dITA: -12 }).detail).toMatch(/darker/);
  });
  it.each([[1, 1, "pass"], [0.95, 1.2, "pass"], [0.93, 1, "warn"], [0.89, 1, "fail"], [null, null, "unknown"]] as const)("body %s/%s → %s", (w, h, st) => {
    expect(bodyStreak(card, { ...cv, waistRatio: w, hipRatio: h }).status).toBe(st);
  });
  it("fitted pieces cap narrowing at warn", () => {
    expect(bodyStreak({ ...card, fit: "fitted" }, { ...cv, waistRatio: 0.8 }).status).toBe("warn");
  });
  it("widening never counts (lehengas flare)", () => {
    expect(bodyStreak(card, { ...cv, waistRatio: 1.4, hipRatio: 1.6 }).status).toBe("pass");
  });
  it.each([["floor", "pass"], ["ankle", "warn"], ["mid_calf", "fail"]] as const)("length observed %s → %s", (obs, st) => {
    expect(lengthStreak(card, { ...vlm, length: { ...vlm.length, observed: obs } }).status).toBe(st);
  });
  it("length unknown without AI or when hidden", () => {
    expect(lengthStreak(card, null).status).toBe("unknown");
    expect(lengthStreak({ ...card, sleeve: "not_applicable" }, { ...vlm, length: { ...vlm.length, observed: "not_visible" } }).status).toBe("unknown");
  });
  it("details: missing component fails, open closure warns, hidden is unknown", () => {
    expect(detailsStreak(card, { ...vlm, components: [{ name: "dupatta", status: "missing" }] })).toMatchObject({ status: "fail", detail: "Dupatta missing." });
    expect(detailsStreak(card, { ...vlm, closure: { expected: "hooks", observed: "open" } }).status).toBe("warn");
    expect(detailsStreak(card, { ...vlm, key_details: [{ name: "zari embroidery", status: "not_visible" }] }).status).toBe("unknown");
    expect(detailsStreak(card, vlm).status).toBe("pass");
  });
  it("face: SSIM bands and artifacts", () => {
    expect(faceStreak(cv, vlm).status).toBe("pass");
    expect(faceStreak({ ...cv, ssim: 0.45 }, vlm).status).toBe("pass"); // faithful live renders score 0.40–0.79
    expect(faceStreak({ ...cv, ssim: 0.2 }, vlm).status).toBe("warn");
    expect(faceStreak(cv, { ...vlm, artifacts: [{ type: "face_changed", severity: "major" }] }).status).toBe("fail");
    expect(faceStreak(cv, { ...vlm, artifacts: [{ type: "second_person", severity: "major" }] }).status).toBe("fail");
    expect(faceStreak(cv, { ...vlm, artifacts: [{ type: "distorted_hands", severity: "minor" }] }).status).toBe("warn");
    expect(faceStreak(cv, null).status).toBe("unknown");
    expect(faceStreak(cv, { ...vlm, artifacts: [{ type: "body_reshaped", severity: "major" }] }).status).toBe("pass");
  });
  it("body falls back to Claude when arms block the measuring lines", () => {
    const blind = { ...cv, waistRatio: null, hipRatio: null };
    expect(bodyStreak(card, blind).status).toBe("unknown");
    expect(bodyStreak(card, blind, vlm)).toMatchObject({ status: "pass", aiJudged: true });
    expect(bodyStreak(card, blind, { ...vlm, artifacts: [{ type: "body_reshaped", severity: "minor" }] }).status).toBe("warn");
    expect(bodyStreak(card, cv, { ...vlm, artifacts: [{ type: "body_reshaped", severity: "major" }] }).status).toBe("fail");
  });
  it("cultural: erased/altered fail, not visible warns, covered is fine", () => {
    const pd = (in_result: Verification["person_details"][number]["in_result"]) => ({ ...vlm, person_details: [{ type: "bindi" as const, location: "forehead", in_result }] });
    expect(culturalStreak(pd("erased")).status).toBe("fail");
    expect(culturalStreak(pd("altered")).status).toBe("fail");
    expect(culturalStreak(pd("not_visible")).status).toBe("warn");
    expect(culturalStreak(pd("covered_by_garment")).status).toBe("pass");
    expect(culturalStreak({ ...vlm, person_details: [] }).status).toBe("pass");
  });
});

const S = (o: Partial<Record<keyof Streaks, Streak["status"]>> = {}): Streaks => {
  const base = { colour: "pass", length: "pass", details: "pass", skin: "pass", body: "pass", face: "pass", cultural: "pass", ...o };
  return Object.fromEntries(Object.entries(base).map(([k, status]) => [k, { status, detail: `${k} ${status}` }])) as Streaks;
};

describe("verdict", () => {
  it.each([
    [S(), true, "khara"],
    [S({ length: "warn" }), true, "khara"],
    [S({ length: "warn", details: "warn" }), true, "caution"],
    [S({ details: "unknown" }), true, "khara"],
    [S({ colour: "unknown" }), true, "caution"],
    [S({ skin: "unknown" }), true, "caution"],
    [S({ body: "unknown" }), true, "caution"],
    [S(), false, "caution"],
    [S({ cultural: "fail" }), true, "not_faithful"],
    [S({ colour: "unknown", length: "unknown", details: "unknown", skin: "unknown", body: "unknown", face: "unknown", cultural: "unknown" }), false, "unchecked"],
  ] as const)("%# → %s", (s, ai, v) => expect(verdict(s, ai)).toBe(v));
  it("computeStreaks on a faithful render is KHARA", () => {
    expect(verdict(computeStreaks(card, cv, vlm), true)).toBe("khara");
  });
});

describe("certify (fairness gate)", () => {
  const k = { verdict: "khara" as const, streaks: S() };
  it("needs 3 renders", () => expect(certify([k, k]).outcome).toBe("insufficient_data"));
  it("certifies 4/4", () => expect(certify([k, k, k, k]).outcome).toBe("certified"));
  it("75% KHARA is enough", () => expect(certify([k, k, k, { verdict: "caution", streaks: S({ length: "warn", details: "warn" }) }]).outcome).toBe("certified"));
  it("below 75% is not ready", () => expect(certify([k, k, { verdict: "caution", streaks: S() }, { verdict: "caution", streaks: S() }]).outcome).toBe("not_ready"));
  it("one person-side fail on any body blocks certification", () => {
    const r = certify([k, k, k, k, k, k, k, { verdict: "not_faithful", streaks: S({ skin: "fail" }) }]);
    expect(r.outcome).toBe("not_ready");
    expect(r.reasons.join(" ")).toMatch(/Fairness gate/);
  });
  it("aggregates reasons per body", () => {
    const miss = { verdict: "not_faithful" as const, streaks: { ...S({ details: "fail" }), details: { status: "fail" as const, detail: "Dupatta missing." } } };
    expect(readiness([k, miss, miss, k]).reasons).toEqual(["Dupatta missing on 2 of 4 bodies"]);
  });
});
