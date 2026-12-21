import "server-only";
import { cookies } from "next/headers";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { getDb, newId, schema } from "@/lib/db";

const SESSION_COOKIE = "k_sid";
const ADMIN_COOKIE = "k_admin";
const enc = new TextEncoder();

async function hmac(value: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Buffer.from(await crypto.subtle.sign("HMAC", key, enc.encode(value))).toString("base64url");
}

/** Constant-time string compare (hash both sides first so lengths match). */
export async function safeEqual(a: string, b: string) {
  const [x, y] = await Promise.all([hmac(a), hmac(b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

async function readSigned(name: string) {
  const raw = (await cookies()).get(name)?.value;
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  if (i < 1) return null;
  const value = raw.slice(0, i);
  return (await safeEqual(raw.slice(i + 1), await hmac(value))) ? value : null;
}

async function writeSigned(name: string, value: string, maxAge: number) {
  (await cookies()).set(name, `${value}.${await hmac(value)}`, { ...cookieOpts, maxAge });
}

export async function getSession() {
  const id = await readSigned(SESSION_COOKIE);
  if (!id) return null;
  const db = await getDb();
  const [row] = await db.select().from(schema.sessions).where(and(eq(schema.sessions.id, id), isNull(schema.sessions.deletedAt)));
  return row ?? null;
}

export async function getOrCreateSession() {
  const existing = await getSession();
  if (existing) return existing;
  const db = await getDb();
  const [row] = await db.insert(schema.sessions).values({ id: newId() }).returning();
  await writeSigned(SESSION_COOKIE, row.id, 60 * 60 * 24 * 30);
  return row;
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

// ---------- admin ----------
export async function isAdmin(req?: Request) {
  const bearer = req?.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (bearer && (await safeEqual(bearer, env.ADMIN_TOKEN))) return true;
  return (await readSigned(ADMIN_COOKIE)) === "admin";
}
export const setAdminCookie = () => writeSigned(ADMIN_COOKIE, "admin", 60 * 60 * 12);
export const clearAdminCookie = async () => (await cookies()).delete(ADMIN_COOKIE);

// ---------- judge codes ----------
export const hashCode = async (code: string) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", enc.encode(code.trim().toUpperCase()))).toString("hex");

export async function judgeQuota(session: { judgeCodeId: string | null } | null) {
  if (!session?.judgeCodeId) return null;
  const db = await getDb();
  const [c] = await db.select().from(schema.judgeCodes).where(eq(schema.judgeCodes.id, session.judgeCodeId));
  if (!c || c.expiresAt < new Date()) return null;
  return { id: c.id, label: c.label, quota: c.quota, used: c.used, left: Math.max(0, c.quota - c.used) };
}

/** Atomically take `n` renders from the judge's quota. False when not enough is left. */
export async function consumeJudgeQuota(codeId: string, n: number) {
  const db = await getDb();
  const rows = await db.update(schema.judgeCodes)
    .set({ used: sql`${schema.judgeCodes.used} + ${n}` })
    .where(and(eq(schema.judgeCodes.id, codeId), sql`${schema.judgeCodes.used} + ${n} <= ${schema.judgeCodes.quota}`, gt(schema.judgeCodes.expiresAt, new Date())))
    .returning({ id: schema.judgeCodes.id });
  return rows.length === 1;
}

/** Who is acting: admin, a judge with quota, or nobody with write rights. */
export async function getActor(req?: Request) {
  if (await isAdmin(req)) return { kind: "admin" as const, session: await getSession(), quota: null };
  const session = await getSession();
  const quota = await judgeQuota(session);
  if (quota) return { kind: "judge" as const, session: session!, quota };
  return { kind: "public" as const, session, quota: null };
}

/** Simple per-session rate limit backed by Postgres (no Redis). */
export async function rateLimit(sessionId: string, kind: string, max: number, windowMs: number) {
  const db = await getDb();
  const since = new Date(Date.now() - windowMs);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.rateEvents)
    .where(and(eq(schema.rateEvents.sessionId, sessionId), eq(schema.rateEvents.kind, kind), gt(schema.rateEvents.createdAt, since)));
  if (n >= max) return false;
  await db.insert(schema.rateEvents).values({ id: newId(), sessionId, kind });
  return true;
}
