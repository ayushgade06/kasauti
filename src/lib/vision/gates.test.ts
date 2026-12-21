import { describe, expect, it } from "vitest";
import { allGatesPass, evaluateGates, type GateInput, type Landmark } from "./gates";

function lms(): Landmark[] {
  const l: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  l[11] = { x: 0.6, y: 0.3, visibility: 1 }; l[12] = { x: 0.4, y: 0.3, visibility: 1 };
  l[23] = { x: 0.57, y: 0.55, visibility: 1 }; l[24] = { x: 0.43, y: 0.55, visibility: 1 };
  return l;
}
const good = (): GateInput => ({
  poseCount: 1, faceComponents: 1, landmarks: lms(), personBBoxHeightFrac: 0.8,
  sharpness: 100, meanL: 55, clippedFrac: 0.005, longEdge: 1024,
});
const failed = (i: GateInput) => evaluateGates(i).filter((g) => !g.pass).map((g) => g.id);

describe("gates", () => {
  it("good passes all 7", () => {
    const r = evaluateGates(good());
    expect(r).toHaveLength(7);
    expect(allGatesPass(r)).toBe(true);
  });
  it("one_person", () => {
    expect(failed({ ...good(), poseCount: 2 })).toEqual(["one_person"]);
    expect(failed({ ...good(), poseCount: 0 })).toContain("one_person");
    expect(failed({ ...good(), faceComponents: 2 })).toEqual(["one_person"]);
    expect(failed({ ...good(), faceComponents: 0 })).toEqual([]);
  });
  it("full_body", () => {
    const l = lms(); l[27].visibility = 0.5;
    expect(failed({ ...good(), landmarks: l })).toEqual(["full_body", "front_facing"]);
    const l2 = lms(); l2[27].visibility = 0.51;
    expect(failed({ ...good(), landmarks: l2 })).toEqual([]);
    expect(failed({ ...good(), landmarks: null })).toEqual(["full_body", "front_facing"]);
  });
  it("framing", () => {
    expect(failed({ ...good(), personBBoxHeightFrac: 0.6 })).toEqual([]);
    expect(failed({ ...good(), personBBoxHeightFrac: 0.59 })).toEqual(["framing"]);
  });
  it("front_facing", () => {
    const l = lms(); l[0].x = 0.7;
    expect(failed({ ...good(), landmarks: l })).toEqual(["front_facing"]);
    const n = lms(); n[23].x = 0.5; n[24].x = 0.5; // hip width 0
    expect(failed({ ...good(), landmarks: n })).toEqual(["front_facing"]);
    const t = lms(); t[11].x = 0.8; t[12].x = 0.2; // ratio 0.6/0.14 > 1.6
    expect(failed({ ...good(), landmarks: t })).toEqual(["front_facing"]);
  });
  it("sharpness", () => {
    expect(failed({ ...good(), sharpness: 60 })).toEqual([]);
    expect(failed({ ...good(), sharpness: 59.9 })).toEqual(["sharpness"]);
  });
  it("exposure", () => {
    expect(failed({ ...good(), meanL: 24 })).toEqual(["exposure"]);
    expect(failed({ ...good(), meanL: 86 })).toEqual(["exposure"]);
    expect(failed({ ...good(), meanL: 25 })).toEqual([]);
    expect(failed({ ...good(), clippedFrac: 0.02 })).toEqual(["exposure"]);
  });
  it("size", () => {
    expect(failed({ ...good(), longEdge: 768 })).toEqual([]);
    expect(failed({ ...good(), longEdge: 767 })).toEqual(["size"]);
  });
});
