import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { z } from "zod";
import { env, isMockVlm } from "@/lib/env";
import { log } from "@/lib/log";
import { VerificationSchema, type Box, type GarmentCard, type Verification } from "@/lib/kasauti/types";
import { budgetStatus, costOf, recordSpend } from "./budget";

export const MODEL = "claude-opus-5-5";

export type VerifyInput = {
  renderId: string;
  card: GarmentCard;
  product: Uint8Array;
  person: Uint8Array;
  result: Uint8Array;
  personBox?: Box | null;
  resultBox?: Box | null;
  productName?: string;
};
export type VerifyOutcome =
  | { ok: true; verification: Verification; model: string; ms: number; inputTokens: number; outputTokens: number }
  | { ok: false; note: string; ms: number; model?: string };

/** Crop to the person (+5 % margin) and downscale to ≤ 640 px (cost: ~550 tokens per image). VLM input only: stored results are never touched. */
async function prep(bytes: Uint8Array, box?: Box | null) {
  let img = sharp(bytes).rotate();
  if (box) {
    const meta = await sharp(bytes).metadata();
    const W = meta.width ?? 0, H = meta.height ?? 0;
    const m = 0.05;
    const left = Math.max(0, Math.floor((box.x - m) * W)), top = Math.max(0, Math.floor((box.y - m) * H));
    const width = Math.min(W - left, Math.ceil((box.w + 2 * m) * W)), height = Math.min(H - top, Math.ceil((box.h + 2 * m) * H));
    if (width > 32 && height > 32) img = img.extract({ left, top, width, height });
  }
  const out = await img.resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  return out.toString("base64");
}

const SYSTEM = `You verify AI virtual try-on images for faithfulness. You are an inspector, not a stylist.
Rules:
- Judge only what is visible. If something cannot be seen clearly, answer "not_visible" instead of guessing.
- Describe garments and items, never people. Never comment on or infer age, ethnicity, religion, body size or attractiveness.
- Compare IMAGE 3 (the AI try-on result) against IMAGE 1 (the product) and IMAGE 2 (the person's original photo).
- person_details: list the personal or cultural details visible in IMAGE 2 (bindi, tilak, sindoor, mehndi, turban/pagri, headscarf/hijab, glasses, nose ring, earrings, necklace/mangalsutra, bangles, tattoo, beard) and their state in IMAGE 3. Use "covered_by_garment" when the new garment legitimately covers it. Return an empty list if there are none.
- artifacts: only real image defects in IMAGE 3 (extra or missing limb, distorted hands, a second person, a changed face, garbled text/logo, changed background, a body visibly slimmer or wider than in IMAGE 2 beyond what the garment's cut explains = body_reshaped). Empty list if none.
- summary: one plain sentence (max 200 characters) about the garment's faithfulness.`;

function userPrompt(card: GarmentCard) {
  return `Garment Card (the brand's definition of this product):
- type: ${card.garment_type}; components: ${card.components.join(", ") || "none listed"}
- expected hem length: ${card.length}; expected sleeve: ${card.sleeve}
- closure: ${card.closure} (should be worn closed if it has buttons/zip/hooks)
- key details: ${card.key_details.map((d) => `${d.name}${d.location ? ` (${d.location})` : ""}`).join("; ") || "none listed"}

Report the observed hem and sleeve length in IMAGE 3, whether each listed component and key detail is present / missing / altered / not_visible in IMAGE 3 (use the same names as listed), the closure state, person_details and artifacts.`;
}

const g = globalThis as unknown as { __anthropic?: Anthropic };
const client = () => (g.__anthropic ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 }));

export async function verify(input: VerifyInput): Promise<VerifyOutcome> {
  const t0 = Date.now();
  if (isMockVlm) return mockVerify(input, t0);

  // ponytail: check-then-spend is not atomic; concurrent calls can overshoot the cap by ≈ $0.02 each. Fine at this volume.
  const budget = await budgetStatus();
  if (!budget.open) return { ok: false, note: "AI check paused: budget reached", ms: 0 };
  if (!env.ANTHROPIC_API_KEY) return { ok: false, note: "AI check not configured", ms: 0 };

  try {
    const [p, o, r] = await Promise.all([prep(input.product), prep(input.person, input.personBox), prep(input.result, input.resultBox ?? input.personBox)]);
    const img = (data: string) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } });
    const res = await client().beta.messages.create({
      model: MODEL,
      max_tokens: 1200,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: JSON_SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "IMAGE 1 — product photo" }, img(p),
          { type: "text", text: "IMAGE 2 — original person photo" }, img(o),
          { type: "text", text: "IMAGE 3 — AI try-on result" }, img(r),
          { type: "text", text: userPrompt(input.card) },
        ],
      }],
    } as Parameters<ReturnType<typeof client>["beta"]["messages"]["create"]>[0]) as Anthropic.Beta.BetaMessage;

    const ms = Date.now() - t0;
    const usage = res.usage;
    await recordSpend({ renderId: input.renderId, model: res.model, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, costUsd: costOf(usage) });
    log("check.vlm", { renderId: input.renderId, model: res.model, ms, in: usage.input_tokens, out: usage.output_tokens, stop: res.stop_reason });
    if (res.stop_reason === "refusal") return { ok: false, note: "AI check declined this image", ms, model: res.model };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const parsed = VerificationSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return { ok: false, note: "AI check returned an invalid answer", ms, model: res.model };
    const v = parsed.data;
    v.summary = v.summary.slice(0, 200);
    return { ok: true, verification: v, model: res.model, ms, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens };
  } catch (e) {
    log("check.vlm_error", { renderId: input.renderId, error: e instanceof Anthropic.APIError ? `${e.status}` : "exception" });
    return { ok: false, note: "AI check failed", ms: Date.now() - t0 };
  }
}

// JSON Schema for structured outputs, derived from the same zod schema we validate with.
const JSON_SCHEMA = z.toJSONSchema(VerificationSchema, { target: "draft-2020-12" }) as Record<string, unknown>;
delete JSON_SCHEMA.$schema;

/** DEV/TEST ONLY: a faithful answer derived from the card. Add "[mock:dupatta]" to a product name to simulate a missing dupatta. */
function mockVerify(input: VerifyInput, t0: number): VerifyOutcome {
  const missing = input.productName?.includes("[mock:dupatta]") ? "dupatta" : null;
  const v: Verification = {
    length: { expected: input.card.length, observed: input.card.length, confidence: "high" },
    sleeve: { expected: input.card.sleeve, observed: input.card.sleeve === "not_applicable" ? "not_visible" : input.card.sleeve, confidence: "high" },
    components: input.card.components.map((name) => ({ name, status: name.toLowerCase() === missing ? "missing" : "present" })),
    key_details: input.card.key_details.map((d) => ({ name: d.name, status: "present" })),
    closure: { expected: input.card.closure, observed: input.card.closure === "none" ? "not_applicable" : "closed" },
    person_details: [],
    artifacts: [],
    summary: missing ? "The dupatta is missing from the try-on." : "The garment matches the product photo.",
  };
  return { ok: true, verification: v, model: "mock", ms: Date.now() - t0, inputTokens: 0, outputTokens: 0 };
}
