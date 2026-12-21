import "server-only";
import { env } from "@/lib/env";
import { cachedCredits } from "@/lib/clothsy/client";
import { HttpError } from "@/lib/http";
import { consumeJudgeQuota, getActor } from "@/lib/session";

/**
 * Credit + quota guard before any render is created (FR-16).
 * - Admin renders stop at CREDIT_RESERVE so the developer can never eat the judges' reserve.
 * - Judges spend their code's quota (default 12) and may use the reserve, down to zero credits.
 * - The public can never start a live render (they get recorded results).
 */
export async function authorizeRenders(req: Request, n: number) {
  const actor = await getActor(req);
  if (actor.kind === "public")
    throw new HttpError(401, "LIVE_RENDERS_LOCKED", "Live renders need a judge code.", "Recorded results are free to watch; redeem a judge code on /judge for live try-ons.");
  const credits = await cachedCredits();
  if (credits == null) throw new HttpError(503, "ENGINE_UNREACHABLE", "The try-on engine can't be reached right now. Recorded results still work.");
  const floor = actor.kind === "admin" ? env.CREDIT_RESERVE : 0;
  if (credits - n < floor)
    throw new HttpError(402, "CREDITS_RESERVED", actor.kind === "admin" ? `Only ${credits} credits left; ${env.CREDIT_RESERVE} are reserved for judges.` : "Live try-ons are paused: the credit allowance is used up.", "Watch the recorded assay instead.");
  if (actor.kind === "judge" && !(await consumeJudgeQuota(actor.quota.id, n)))
    throw new HttpError(402, "QUOTA_EXHAUSTED", `This judge code has ${actor.quota.left} live render${actor.quota.left === 1 ? "" : "s"} left; this needs ${n}.`, "Watch the recorded assay instead.");
  return actor;
}
