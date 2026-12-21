/** Every threshold in one place. Bump VERSION when anything changes; old checks keep their version. */
export const THRESHOLDS = {
  VERSION: "T1",
  colour: { pass: 8, warn: 14 }, // CIEDE2000 (kL = 2) palette distance
  lengthSteps: { pass: 0, warn: 1 },
  skin: { pass: 5, warn: 10 }, // |ΔITA°|
  body: { pass: 0.95, warn: 0.9 }, // narrowing ratio (only narrowing counts)
  // A 64 px head-crop SSIM is alignment-sensitive: faithful live renders scored 0.40–0.79, so it is only a review flag.
  // Face changes are judged by the AI check (artifact "face_changed").
  face: { ssimReview: 0.25 },
  certify: { minRenders: 3, minKharaShare: 0.75 },
} as const;
