import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handle, readJson } from "@/lib/http";
import { clearSessionCookie, getOrCreateSession, getSession, isAdmin, judgeQuota } from "@/lib/session";
import { deleteSessionData } from "@/lib/privacy";

/** Consent: 18+ attestation + processing consent, before any photo is processed (Appendix C). */
export const POST = handle(async (req: Request) => {
  await readJson(req, z.object({ adult: z.literal(true), consent: z.literal(true) }));
  const s = await getOrCreateSession();
  const db = await getDb();
  const now = new Date();
  await db.update(schema.sessions).set({ adultAttestedAt: now, consentedAt: now }).where(eq(schema.sessions.id, s.id));
  return NextResponse.json({ ok: true, quota: await judgeQuota(s) });
});

export const GET = handle(async () => {
  const s = await getSession();
  return NextResponse.json({ consented: !!s?.consentedAt, admin: await isAdmin(), quota: await judgeQuota(s), hasPhoto: !!s?.clothsyPersonImageId && (s.clothsyPersonImageExpiresAt?.getTime() ?? 0) > Date.now() });
});

/** "Delete my data": session renders, their stored images, Clothsy ids and the cookie. */
export const DELETE = handle(async () => {
  const s = await getSession();
  if (s) await deleteSessionData(s.id);
  await clearSessionCookie();
  return new Response(null, { status: 204 });
});
