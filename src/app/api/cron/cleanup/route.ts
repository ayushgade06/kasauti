import { NextResponse } from "next/server";
import { and, eq, lt } from "drizzle-orm";
import { env } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import { fail, handle } from "@/lib/http";
import { safeEqual } from "@/lib/session";
import { deleteBlobs } from "@/lib/storage";
import { log } from "@/lib/log";

/** Daily retention job: shopper renders older than 7 days are deleted with their images (F12). */
export const GET = handle(async (req: Request) => {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!env.CRON_SECRET || !(await safeEqual(token, env.CRON_SECRET))) return fail(401, "UNAUTHORIZED", "Cron only.");
  const db = await getDb();
  const cutoff = new Date(Date.now() - 7 * 24 * 3600_000);
  const old = await db.select({ id: schema.renders.id, url: schema.renders.resultUrl }).from(schema.renders)
    .where(and(eq(schema.renders.subjectType, "shopper"), lt(schema.renders.createdAt, cutoff)));
  await deleteBlobs(old.map((r) => r.url));
  for (const r of old) await db.delete(schema.renders).where(eq(schema.renders.id, r.id));
  // Measured numbers and Clothsy ids from shopper photos follow the same 7-day retention.
  await db.update(schema.sessions).set({ baseline: null, clothsyPersonImageId: null, clothsyPersonImageExpiresAt: null }).where(lt(schema.sessions.createdAt, cutoff));
  await db.delete(schema.rateEvents).where(lt(schema.rateEvents.createdAt, cutoff));
  log("cron.cleanup", { deleted: old.length });
  return NextResponse.json({ deleted: old.length });
});
