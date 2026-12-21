export type GateId = "one_person" | "full_body" | "framing" | "front_facing" | "sharpness" | "exposure" | "size";
export type GateResult = { id: GateId; pass: boolean; label: string; fix: string; value?: number };
export type Landmark = { x: number; y: number; visibility?: number };
export type GateInput = {
  poseCount: number;
  faceComponents: number;
  landmarks: Landmark[] | null;
  personBBoxHeightFrac: number;
  sharpness: number;
  meanL: number;
  clippedFrac: number;
  longEdge: number;
};

export const GATE_LIMITS = {
  minVisibility: 0.5,
  minBBoxHeight: 0.6,
  shoulderHipMin: 0.7,
  // MediaPipe hip landmarks sit at the joint centres, so a frontal adult measures ~1.6–2.0 (stock panel: 1.63–1.95).
  shoulderHipMax: 2.3,
  minSharpness: 60,
  minL: 25,
  maxL: 85,
  maxClipped: 0.02,
  minLongEdge: 768,
};

const KEY = [0, 11, 12, 23, 24, 27, 28];

export function evaluateGates(i: GateInput): GateResult[] {
  const G = GATE_LIMITS, lm = i.landmarks;
  const fullBody = !!lm && KEY.every((k) => lm[k] !== undefined && (lm[k].visibility ?? 1) > G.minVisibility);
  let front = false, ratio: number | undefined;
  if (lm && fullBody) {
    const sh = Math.abs(lm[11].x - lm[12].x), hip = Math.abs(lm[23].x - lm[24].x);
    ratio = hip > 0 ? sh / hip : undefined;
    const lo = Math.min(lm[11].x, lm[12].x), hi = Math.max(lm[11].x, lm[12].x);
    front = ratio !== undefined && ratio >= G.shoulderHipMin && ratio <= G.shoulderHipMax && lm[0].x >= lo && lm[0].x <= hi;
  }
  return [
    {
      id: "one_person", pass: i.poseCount === 1 && i.faceComponents <= 1,
      label: "Just you in the photo",
      fix: "Make sure only one person is in the frame — no mirrors or posters with faces.",
      value: i.poseCount,
    },
    {
      id: "full_body", pass: fullBody,
      label: "Head to toe in view",
      fix: "Step back so your head and feet are both in the frame.",
    },
    {
      id: "framing", pass: i.personBBoxHeightFrac >= G.minBBoxHeight,
      label: "You fill the frame",
      fix: "Move a little closer so you take up most of the photo's height.",
      value: i.personBBoxHeightFrac,
    },
    {
      id: "front_facing", pass: front,
      label: "Facing the camera",
      fix: "Stand straight on, facing the camera, with your arms relaxed at your sides.",
      value: ratio,
    },
    {
      id: "sharpness", pass: i.sharpness >= G.minSharpness,
      label: "Nice and sharp",
      fix: "Hold the camera steady or tap to focus — the photo looks blurry.",
      value: i.sharpness,
    },
    {
      id: "exposure", pass: i.meanL >= G.minL && i.meanL <= G.maxL && i.clippedFrac < G.maxClipped,
      label: "Good lighting",
      fix: "Find even, natural light — avoid dark rooms, strong backlight, or harsh glare.",
      value: i.meanL,
    },
    {
      id: "size", pass: i.longEdge >= G.minLongEdge,
      label: "Enough detail",
      fix: "Use a higher-resolution photo — the longest side should be at least 768 pixels.",
      value: i.longEdge,
    },
  ];
}

export const allGatesPass = (r: GateResult[]): boolean => r.every((g) => g.pass);
