import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { deleteBlobs } from "@/lib/storage";
import { log } from "@/lib/log";

export async function deleteSessionData(sessionId: string) {
  const db = await getDb();
  const renders = await db.select({ id: schema.renders.id, url: schema.renders.resultUrl }).from(schema.renders).where(eq(schema.renders.sessionId, sessionId));
  await deleteBlobs(renders.map((r) => r.url));
  if (renders.length) await db.delete(schema.renders).where(inArray(schema.renders.id, renders.map((r) => r.id)));
  await db.update(schema.sessions).set({
    deletedAt: new Date(), clothsyPersonImageId: null, clothsyPersonImageExpiresAt: null, baseline: null, consentedAt: null, adultAttestedAt: null,
  }).where(eq(schema.sessions.id, sessionId));
  log("session.deleted", { renders: renders.length });
}
