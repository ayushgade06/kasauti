import { describe, expect, it } from "vitest";
import { composeRepairTitle, composeTitle, fitClauses, pickWinner, repairNeeds, MAX_TITLE } from "./title";
import type { GarmentCard, Streaks } from "./types";

const card: GarmentCard = {
  garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"],
  primary_colours: [{ name: "Maroon", approx_hex: "#7a1f2b" }], fabric_guess: "silk", length: "floor", sleeve: "three_quarter",
  neckline: "round", closure: "hooks", fit: "flared", key_details: [{ name: "zari embroidery", location: "blouse" }], notes: "",
};

describe("title composer", () => {
  it("composes Variant B per the template", () => {
    expect(composeTitle(card)).toBe("Maroon silk lehenga set with dupatta, floor-length, three-quarter sleeves, hook closure, zari embroidery on blouse");
  });
  it("is deterministic and ≤ 120 chars", () => {
    const long = { ...card, key_details: [{ name: "very ".repeat(30) + "long detail", location: "" }] };
    expect(composeTitle(long).length).toBeLessThanOrEqual(MAX_TITLE);
    expect(composeTitle(long)).toBe(composeTitle(long));
    expect(composeTitle(card)).not.toMatch(/very/);
  });
  it("always keeps (and truncates) the head clause", () => {
    expect(fitClauses(["x".repeat(200), "tail"]).length).toBe(120);
  });
  it("kurta set names its extra components", () => {
    expect(composeTitle({ ...card, garment_type: "kurta_set", components: ["kurta", "trousers", "dupatta"], closure: "none", key_details: [] }))
      .toBe("Maroon silk kurta set with trousers and dupatta, floor-length, three-quarter sleeves");
  });
});

const S = (o: Partial<Record<keyof Streaks, "pass" | "warn" | "fail" | "unknown">> = {}, details = "x"): Streaks =>
  Object.fromEntries(Object.entries({ colour: "pass", length: "pass", details: "pass", skin: "pass", body: "pass", face: "pass", cultural: "pass", ...o })
    .map(([k, status]) => [k, { status, detail: k === "details" ? details : k }])) as Streaks;

describe("repair (Variant C)", () => {
  it("length fail puts the length first", () => {
    expect(composeRepairTitle(card, { lengthFail: true, missingComponents: [], closureOpen: false })).toMatch(/^Floor-length maroon silk lehenga set/);
  });
  it("missing dupatta adds a placement hint right after the type", () => {
    expect(composeRepairTitle(card, { lengthFail: false, missingComponents: ["dupatta"], closureOpen: false }))
      .toMatch(/^Maroon silk lehenga set with dupatta, dupatta draped over left shoulder/);
  });
  it("open closure asks for it buttoned", () => {
    expect(composeRepairTitle(card, { lengthFail: false, missingComponents: [], closureOpen: true })).toMatch(/worn buttoned closed/);
  });
  it("only length/details failures are repairable", () => {
    expect(repairNeeds(S({ skin: "fail" }), [])).toBeNull();
    expect(repairNeeds(S({ length: "fail" }), [])?.lengthFail).toBe(true);
    expect(repairNeeds(S({ details: "fail" }), ["dupatta"])?.missingComponents).toEqual(["dupatta"]);
    expect(repairNeeds(S({ details: "warn" }, "Rendered open, but the piece is worn closed."), [])?.closureOpen).toBe(true);
  });
});

describe("winner", () => {
  const c = (variant: string, s: Streaks, colourDE: number) => ({ variant, verdict: "khara" as const, streaks: s, colourDE });
  it("fewest fails, then warns, then ΔE; ties keep the earlier", () => {
    expect(pickWinner([c("A", S({ details: "fail" }), 2), c("B", S(), 9)])?.variant).toBe("B");
    expect(pickWinner([c("A", S({ length: "warn" }), 2), c("B", S(), 9)])?.variant).toBe("B");
    expect(pickWinner([c("A", S(), 6), c("B", S(), 4)])?.variant).toBe("B");
    expect(pickWinner([c("A", S(), 4), c("B", S(), 4)])?.variant).toBe("A");
    expect(pickWinner([])).toBeNull();
  });
});
