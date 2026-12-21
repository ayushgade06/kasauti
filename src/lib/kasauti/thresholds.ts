/** Every threshold in one place. Bump VERSION when anything changes; old checks keep their version. */
export const THRESHOLDS = {
  VERSION: "T1",
  colour: { pass: 8, warn: 14 }, // CIEDE2000 (kL = 2) palette distance
  lengthSteps: { pass: 0, warn: 1 },
  skin: { pass: 5, warn: 10 }, // |ΔITA°|
  body: { pass: 0.95, warn: 0.9 }, // narrowing ratio (only narrowing counts)
  face: { ssimPass: 0.8, ssimWarn: 0.65 },
  certify: { minRenders: 3, minKharaShare: 0.75 },
} as const;
