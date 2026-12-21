import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { getOrCreateSession, hashCode, judgeQuota, rateLimit } from "@/lib/session";

export const POST = handle(async (req: Request) => {
  const { code } = await readJson(req, z.object({ code: z.string().trim().min(4).max(64) }));
  const s = await getOrCreateSession();
  if (!(await rateLimit(s.id, "judge_redeem", 10, 3600_000))) return fail(429, "TOO_MANY_ATTEMPTS", "Too many attempts. Please wait an hour.");
  const db = await getDb();
  const [c] = await db.select().from(schema.judgeCodes).where(and(eq(schema.judgeCodes.codeHash, await hashCode(code)), gt(schema.judgeCodes.expiresAt, new Date())));
  if (!c) return fail(400, "INVALID_CODE", "That code isn't valid.");
  await db.update(schema.sessions).set({ judgeCodeId: c.id }).where(eq(schema.sessions.id, s.id));
  const quota = await judgeQuota({ judgeCodeId: c.id });
  return NextResponse.json({ quotaLeft: quota?.left ?? 0, label: c.label });
});
