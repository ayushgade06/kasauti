import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getBlobBytes } from "@/lib/storage";
import { verify } from "@/lib/claude/verify";
import { log } from "@/lib/log";
import { computeStreaks, verdict } from "./verdict";
import { THRESHOLDS } from "./thresholds";
import type { CheckCv } from "./types";
import { advanceAssay } from "./assay";

export class CheckError extends Error {
  constructor(public code: string, message: string, public http = 400) { super(message); }
}

/**
 * The Kasauti Check for one successful render: CV metrics (computed in the browser) + one budget-capped
 * Claude verification → 7 streaks → verdict. Idempotent: a second call returns the stored check.
 * `shopperPhoto` is used in memory for this call only and never stored.
 */
export async function runCheck(renderId: string, cv: CheckCv, shopperPhoto?: Uint8Array) {
  const db = await getDb();
  const [existing] = await db.select().from(schema.checks).where(eq(schema.checks.renderId, renderId));
  if (existing) return existing;
  const [r] = await db.select().from(schema.renders).where(eq(schema.renders.id, renderId));
  if (!r) throw new CheckError("NOT_FOUND", "Render not found.", 404);
  if (r.status !== "success" || !r.resultUrl) throw new CheckError("NOT_READY", "This render has no result to check yet.", 409);
  const [product] = await db.select().from(schema.products).where(eq(schema.products.id, r.productId));
  if (!product?.card) throw new CheckError("NO_CARD", "The product has no Garment Card.", 409);

  let personBytes: Uint8Array | null = null;
  let personBox = null;
  if (r.subjectType === "panel") {
    const [m] = await db.select().from(schema.panelMembers).where(eq(schema.panelMembers.id, r.panelMemberId!));
    personBytes = m ? (await getBlobBytes(m.photoUrl))?.bytes ?? null : null;
    personBox = m?.baseline?.box ?? null;
  } else {
    personBytes = shopperPhoto ?? null;
    const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, r.sessionId!));
    personBox = s?.baseline?.box ?? null;
  }
  const [productImg, resultImg] = await Promise.all([getBlobBytes(product.imageUrl), getBlobBytes(r.resultUrl)]);

  const outcome = personBytes && productImg && resultImg
    ? await verify({ renderId, card: product.card, product: productImg.bytes, person: personBytes, result: resultImg.bytes, personBox, resultBox: cv.resultBox, productName: product.name })
    : { ok: false as const, note: "AI check skipped: original photo unavailable", ms: 0 };

  const vlm = outcome.ok ? outcome.verification : null;
  const streaks = computeStreaks(product.card, cv, vlm);
  const v = verdict(streaks, !!vlm);
  const [row] = await db.insert(schema.checks).values({
    renderId, cv, vlm, vlmNote: outcome.ok ? null : outcome.note, streaks, verdict: v, thresholdsVersion: THRESHOLDS.VERSION,
    model: outcome.model ?? null, vlmMs: outcome.ms, vlmInputTokens: outcome.ok ? outcome.inputTokens : null, vlmOutputTokens: outcome.ok ? outcome.outputTokens : null,
  }).onConflictDoNothing().returning();
  log("check.done", { renderId, verdict: v, cvMs: Math.round(cv.cvMs), vlmMs: outcome.ms });
  if (r.assayId) await advanceAssay(r.assayId);
  if (!row) {
    const [again] = await db.select().from(schema.checks).where(eq(schema.checks.renderId, renderId));
    return again;
  }
  return row;
}
