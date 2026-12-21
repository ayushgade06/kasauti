import { z } from "zod";

// ---------- Garment Card (Part 19.3), filled by hand in the console ----------
export const GARMENT_TYPES = [
  "kurta", "kurti", "kurta_set", "anarkali", "lehenga_set", "saree", "sherwani", "bandhgala", "nehru_jacket",
  "dupatta", "salwar", "churidar", "dhoti", "shirt", "t_shirt", "dress", "jacket", "trousers", "skirt", "other",
] as const;
export const API_CATEGORIES = ["top", "bottom", "full_outfit", "outerwear"] as const;
export const LENGTHS = ["cropped", "hip", "mid_thigh", "knee", "mid_calf", "ankle", "floor"] as const;
export const SLEEVES = ["sleeveless", "cap", "short", "elbow", "three_quarter", "full", "not_applicable"] as const;
export const CLOSURES = ["none", "front_buttons", "side_buttons", "zip", "tie", "wrap", "hooks", "unknown"] as const;
export const FITS = ["fitted", "regular", "relaxed", "flared"] as const;
export const OCCASIONS = ["haldi", "mehendi", "sangeet", "wedding", "reception"] as const;

export const GarmentCardSchema = z.object({
  garment_type: z.enum(GARMENT_TYPES),
  api_category: z.enum(API_CATEGORIES),
  components: z.array(z.string().trim().min(1).max(40)).max(6),
  primary_colours: z.array(z.object({ name: z.string().trim().min(1).max(40), approx_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) })).max(3),
  fabric_guess: z.string().trim().max(40),
  length: z.enum(LENGTHS),
  sleeve: z.enum(SLEEVES),
  neckline: z.string().trim().max(40),
  closure: z.enum(CLOSURES),
  fit: z.enum(FITS),
  key_details: z.array(z.object({ name: z.string().trim().min(1).max(60), location: z.string().trim().max(40) })).max(5),
  notes: z.string().max(300),
});
export type GarmentCard = z.infer<typeof GarmentCardSchema>;

// ---------- Vision outputs ----------
export const LabSchema = z.object({ L: z.number(), a: z.number(), b: z.number() });
export const ClusterSchema = LabSchema.extend({ weight: z.number().min(0).max(1) });
export const PaletteSchema = z.array(ClusterSchema).min(1).max(8);
export type Palette = z.infer<typeof PaletteSchema>;

export const BoxSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
export type Box = z.infer<typeof BoxSchema>;

/** Numeric baseline of a person photo. No images, no embeddings. */
export const PersonBaselineSchema = z.object({
  itaFace: z.number().nullable(),
  itaBody: z.number().nullable(),
  shoulderPx: z.number(),
  waistRatio: z.number().nullable(), // waist width / shoulder width
  hipRatio: z.number().nullable(),
  head: z.array(z.number()).length(64 * 64).nullable(), // 64×64 grayscale head crop for SSIM
  box: BoxSchema, // person bounding box, normalised
  w: z.number(),
  h: z.number(),
});
export type PersonBaseline = z.infer<typeof PersonBaselineSchema>;

export const CheckCvSchema = z.object({
  colourDE: z.number().nullable(),
  itaIn: z.number().nullable(),
  itaOut: z.number().nullable(),
  dITA: z.number().nullable(),
  waistRatio: z.number().nullable(),
  hipRatio: z.number().nullable(),
  ssim: z.number().nullable(),
  resultPalette: PaletteSchema.nullable(),
  resultBox: BoxSchema.nullable(),
  cvMs: z.number(),
  note: z.string().max(200).optional(),
});
export type CheckCv = z.infer<typeof CheckCvSchema>;

// ---------- VLM verification (Part 19.3) ----------
const presence = z.enum(["present", "missing", "altered", "not_visible"]);
export const PERSON_DETAIL_TYPES = ["bindi", "tilak", "sindoor", "mehndi", "turban", "headscarf", "glasses", "nose_ring", "earrings", "necklace", "bangles", "tattoo", "beard", "other"] as const;
export const ARTIFACT_TYPES = ["extra_or_missing_limb", "distorted_hands", "second_person", "face_changed", "garbled_text_or_logo", "background_changed", "body_reshaped", "other"] as const;
export const VerificationSchema = z.object({
  length: z.object({ expected: z.string(), observed: z.enum([...LENGTHS, "not_visible"]), confidence: z.enum(["low", "medium", "high"]) }),
  sleeve: z.object({ expected: z.string(), observed: z.enum([...SLEEVES, "not_visible"]), confidence: z.enum(["low", "medium", "high"]) }),
  components: z.array(z.object({ name: z.string(), status: presence })),
  key_details: z.array(z.object({ name: z.string(), status: presence })),
  closure: z.object({ expected: z.string(), observed: z.enum(["closed", "open", "not_visible", "not_applicable"]) }),
  person_details: z.array(z.object({
    type: z.enum(PERSON_DETAIL_TYPES),
    location: z.string(),
    in_result: z.enum(["kept", "erased", "altered", "covered_by_garment", "not_visible"]),
  })),
  artifacts: z.array(z.object({ type: z.enum(ARTIFACT_TYPES), severity: z.enum(["minor", "major"]) })),
  summary: z.string(),
});
export type Verification = z.infer<typeof VerificationSchema>;

// ---------- Streaks and verdicts (Part 18.1) ----------
export const STREAK_IDS = ["colour", "length", "details", "skin", "body", "face", "cultural"] as const;
export type StreakId = (typeof STREAK_IDS)[number];
export const PRODUCT_STREAKS: StreakId[] = ["colour", "length", "details"];
export const PERSON_STREAKS: StreakId[] = ["skin", "body", "face", "cultural"];
export type StreakStatus = "pass" | "warn" | "fail" | "unknown";
export type Streak = { status: StreakStatus; value?: string; detail: string; aiJudged?: boolean };
export type Streaks = Record<StreakId, Streak>;
export type Verdict = "khara" | "caution" | "not_faithful" | "unchecked";

export type Readiness = { khara: number; caution: number; notFaithful: number; unchecked: number; total: number; reasons: string[] };
export type CertifyOutcome = "certified" | "not_ready" | "insufficient_data";
export type CertifySummary = { outcome: CertifyOutcome; reasons: string[]; readiness: Readiness };
export type TitleVariant = { variant: "A" | "B" | "C"; title: string; renderId: string };

export const STREAK_LABELS: Record<StreakId, string> = {
  colour: "Colour", length: "Length", details: "Details", skin: "Skin tone", body: "Body shape", face: "Face & integrity", cultural: "Cultural & personal details",
};
