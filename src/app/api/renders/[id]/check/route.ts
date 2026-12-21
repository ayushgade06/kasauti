import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readImage } from "@/lib/http";
import { getActor } from "@/lib/session";
import { CheckCvSchema } from "@/lib/kasauti/types";
import { CheckError, runCheck } from "@/lib/kasauti/check";

/**
 * Run the Kasauti Check. Panel renders: `{cv}` JSON from an admin or judge browser.
 * Shopper renders: multipart `cv` + `photo` from the session that created it; the photo is used for this call only.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/renders/[id]/check">) => {
  const id = (await ctx.params).id;
  const db = await getDb();
  const [r] = await db.select().from(schema.renders).where(eq(schema.renders.id, id));
  if (!r) return fail(404, "NOT_FOUND", "Render not found.");
  const actor = await getActor(req);
  let cvRaw: unknown, photo: Uint8Array | undefined;
  if (r.subjectType === "shopper") {
    if (actor.session?.id !== r.sessionId) return fail(403, "FORBIDDEN", "Only the shopper who made this try-on can check it.");
    const form = await req.formData();
    cvRaw = JSON.parse(String(form.get("cv") ?? "null"));
    photo = form.get("photo") ? (await readImage(form.get("photo"), { minSide: 256 })).bytes : undefined;
  } else {
    if (actor.kind === "public") return fail(401, "UNAUTHORIZED", "Checks for panel renders come from the console (admin or judge).");
    cvRaw = ((await req.json()) as { cv?: unknown }).cv;
  }
  const cv = CheckCvSchema.parse(cvRaw);
  try {
    const c = await runCheck(id, cv, photo);
    return NextResponse.json({ streaks: c.streaks, verdict: c.verdict, summary: c.vlm?.summary ?? null, vlmNote: c.vlmNote });
  } catch (e) {
    if (e instanceof CheckError) return fail(e.http, e.code, e.message);
    throw e;
  }
});
