import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readImage } from "@/lib/http";
import { getActor, rateLimit } from "@/lib/session";
import { clothsy } from "@/lib/clothsy/client";
import { describeError, errorCode } from "@/lib/clothsy/errors";
import { PersonBaselineSchema } from "@/lib/kasauti/types";

/**
 * The shopper photo goes straight to Clothsy (free upload, id valid 24 h). We keep only that id and the
 * numeric CV baseline; the bytes are discarded when this request ends (NFR-5).
 */
export const POST = handle(async (req: Request) => {
  const actor = await getActor(req);
  const s = actor.session;
  if (!s?.consentedAt) return fail(403, "CONSENT_REQUIRED", "Please agree to the consent statement first.");
  if (actor.kind === "public") return fail(401, "LIVE_RENDERS_LOCKED", "Live try-ons need a judge code.", "Try the recorded sample shopper instead.");
  if (!(await rateLimit(s.id, "shopper_photo", 10, 3600_000))) return fail(429, "TOO_MANY_PHOTOS", "That's a lot of photos. Please wait a bit.");
  const form = await req.formData();
  const baseline = PersonBaselineSchema.parse(JSON.parse(String(form.get("baseline") ?? "null")));
  const img = await readImage(form.get("photo"), { minSide: 768 });
  try {
    const up = await clothsy().upload(img.bytes, img.contentType);
    const db = await getDb();
    await db.update(schema.sessions).set({ clothsyPersonImageId: up.id, clothsyPersonImageExpiresAt: up.expiresAt, baseline }).where(eq(schema.sessions.id, s.id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    const code = errorCode(e);
    const info = describeError(code);
    return fail(info.http === 200 ? 422 : info.http, code === "PERSON_PHOTO_REJECTED" ? "PHOTO_REJECTED" : code, info.message);
  }
});
