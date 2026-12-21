import "server-only";
import { and, asc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, newId, schema } from "@/lib/db";
import { clothsy, noteCreditsUsed } from "@/lib/clothsy/client";
import { describeError, errorCode } from "@/lib/clothsy/errors";
import { getBlobBytes, hasAiLabel, putBlob, sniffImage } from "@/lib/storage";
import { log } from "@/lib/log";
import { nextPollMs, startSlots, MIN_POLL_GAP_MS, STUCK_STARTING_MS } from "./rate";

type Render = typeof schema.renders.$inferSelect;
export type Subject = { type: "panel"; panelMemberId: string } | { type: "shopper"; sessionId: string };

const MAX_ATTEMPTS = 5;
const TERMINAL = new Set(["success", "failed", "error"]);

/** A terminal failure can complete an assay (dynamic import avoids an import cycle). */
async function notifyAssay(r: Render) {
  if (!r?.assayId) return;
  const { advanceAssay } = await import("@/lib/kasauti/assay");
  await advanceAssay(r.assayId);
}

export type NewRender = { kind: Render["kind"]; productId: string; subject: Subject; title: string; assayId?: string | null };

/** Row values for a new render. The idempotency key is created and stored BEFORE any call to Clothsy. */
export function renderValues(p: NewRender) {
  return {
    id: newId(),
    kind: p.kind,
    productId: p.productId,
    assayId: p.assayId ?? null,
    subjectType: p.subject.type,
    panelMemberId: p.subject.type === "panel" ? p.subject.panelMemberId : null,
    sessionId: p.subject.type === "shopper" ? p.subject.sessionId : null,
    titleUsed: p.title.slice(0, 120),
    idempotencyKey: `kas_${newId().replaceAll("-", "")}`,
  } satisfies typeof schema.renders.$inferInsert;
}

export async function createRender(p: NewRender) {
  const db = await getDb();
  const [row] = await db.insert(schema.renders).values(renderValues(p)).returning();
  log("render.created", { renderId: row.id, kind: row.kind });
  await startQueued();
  return row;
}

/**
 * Start queued renders while fewer than 11 started in the last 60 s. The decision runs under a
 * Postgres advisory lock so two function instances can never exceed Clothsy's 12/min limit.
 * Renders stuck in `starting` for 30 s are re-sent with the SAME idempotency key (never double-charged).
 */
export async function startQueued() {
  const db = await getDb();
  const claimed = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
    const now = new Date();
    const stuck = await tx.select({ id: schema.renders.id, attempt: schema.renders.attempt }).from(schema.renders)
      .where(and(eq(schema.renders.status, "starting"), lt(schema.renders.startedAt, new Date(now.getTime() - STUCK_STARTING_MS))));
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.renders)
      .where(gt(schema.renders.startedAt, new Date(now.getTime() - 60_000)));
    let slots = startSlots(n);
    const ids: string[] = [];
    for (const s of stuck) {
      if (s.attempt >= MAX_ATTEMPTS) {
        await tx.update(schema.renders).set({ status: "error", errorCode: "START_FAILED", errorMessage: describeError("START_FAILED").message })
          .where(eq(schema.renders.id, s.id));
        continue;
      }
      if (slots <= 0) break;
      ids.push(s.id);
      slots--;
    }
    if (slots > 0) {
      const queued = await tx.select({ id: schema.renders.id }).from(schema.renders)
        .where(eq(schema.renders.status, "queued")).orderBy(asc(schema.renders.createdAt)).limit(slots);
      ids.push(...queued.map((q) => q.id));
    }
    if (ids.length)
      await tx.update(schema.renders).set({ status: "starting", startedAt: now, attempt: sql`${schema.renders.attempt} + 1` })
        .where(inArray(schema.renders.id, ids));
    return ids;
  });
  await Promise.all(claimed.map(startOne));
  return claimed.length;
}

async function startOne(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(schema.renders).where(eq(schema.renders.id, id));
  if (!r) return;
  try {
    const [garmentImageId, personImageId] = await Promise.all([productImageId(r.productId), subjectImageId(r)]);
    const created = await clothsy().create({ personImageId, garmentImageId, title: r.titleUsed, idempotencyKey: r.idempotencyKey });
    await db.update(schema.renders).set({ status: "pending", clothsyTryonId: created.id, acceptedAt: new Date() }).where(eq(schema.renders.id, id));
    log("render.started", { renderId: id, attempt: r.attempt });
  } catch (e) {
    const code = errorCode(e);
    const info = describeError(code);
    log("render.start_error", { renderId: id, code, attempt: r.attempt });
    if (code === "RATE_LIMITED") {
      // Clothsy refused the start, so it doesn't count: back in line.
      await db.update(schema.renders).set({ status: "queued", startedAt: null }).where(eq(schema.renders.id, id));
    } else if (!info.retryable) {
      const [failed] = await db.update(schema.renders).set({ status: "error", errorCode: code, errorMessage: info.message, completedAt: new Date() })
        .where(eq(schema.renders.id, id)).returning();
      if (code === "GARMENT_REJECTED")
        await db.update(schema.products).set({ status: "unsupported" }).where(eq(schema.products.id, r.productId));
      await notifyAssay(failed);
    }
    // Retryable codes stay in `starting`; recovery re-sends the same key after 30 s.
  }
}

const FRESH_MS = 30 * 60_000; // re-upload when the 24 h id has < 30 min left

async function productImageId(productId: string) {
  const db = await getDb();
  const [p] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
  if (!p) throw Object.assign(new Error("product missing"), { code: "NOT_FOUND" });
  if (p.clothsyImageId && p.clothsyImageExpiresAt && p.clothsyImageExpiresAt.getTime() - Date.now() > FRESH_MS) return p.clothsyImageId;
  const img = await getBlobBytes(p.imageUrl);
  if (!img) throw Object.assign(new Error("product image missing"), { code: "IMAGE_REJECTED" });
  const up = await clothsy().upload(img.bytes, img.contentType as "image/jpeg");
  await db.update(schema.products).set({ clothsyImageId: up.id, clothsyImageExpiresAt: up.expiresAt }).where(eq(schema.products.id, productId));
  return up.id;
}

async function subjectImageId(r: Render) {
  const db = await getDb();
  if (r.subjectType === "panel") {
    const [m] = await db.select().from(schema.panelMembers).where(eq(schema.panelMembers.id, r.panelMemberId!));
    if (!m) throw Object.assign(new Error("panel member missing"), { code: "NOT_FOUND" });
    if (m.clothsyImageId && m.clothsyImageExpiresAt && m.clothsyImageExpiresAt.getTime() - Date.now() > FRESH_MS) return m.clothsyImageId;
    const img = await getBlobBytes(m.photoUrl);
    if (!img) throw Object.assign(new Error("panel photo missing"), { code: "IMAGE_REJECTED" });
    const up = await clothsy().upload(img.bytes, img.contentType as "image/jpeg");
    await db.update(schema.panelMembers).set({ clothsyImageId: up.id, clothsyImageExpiresAt: up.expiresAt }).where(eq(schema.panelMembers.id, m.id));
    return up.id;
  }
  // Shopper photos are never stored by us: only Clothsy's 24 h id. If it lapsed, the shopper re-adds the photo.
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, r.sessionId!));
  if (!s?.clothsyPersonImageId || !s.clothsyPersonImageExpiresAt || s.clothsyPersonImageExpiresAt.getTime() < Date.now() + 60_000)
    throw Object.assign(new Error("shopper photo expired"), { code: "INVALID_IMAGE_ID" });
  return s.clothsyPersonImageId;
}

/** Advance one render: start queued work, poll Clothsy (deduped and budgeted), persist the result byte-exact. */
export async function pollRender(id: string) {
  await startQueued();
  const db = await getDb();
  const [claimed] = await db.update(schema.renders)
    .set({ lastPolledAt: new Date(), pollCount: sql`${schema.renders.pollCount} + 1` })
    .where(and(eq(schema.renders.id, id), eq(schema.renders.status, "pending"),
      or(isNull(schema.renders.lastPolledAt), lt(schema.renders.lastPolledAt, new Date(Date.now() - MIN_POLL_GAP_MS)))))
    .returning();
  if (claimed?.clothsyTryonId) {
    try {
      const t = await clothsy().retrieve(claimed.clothsyTryonId);
      log("render.polled", { renderId: id, status: t.status, polls: claimed.pollCount });
      if (t.status === "success" && t.resultUrl) await persistResult(claimed, t.resultUrl);
      else if (t.status === "failed") {
        const [failed] = await db.update(schema.renders).set({
          status: "failed", errorCode: "TRYON_FAILED", errorMessage: (t.message || describeError("TRYON_FAILED").message).slice(0, 300), completedAt: new Date(),
        }).where(eq(schema.renders.id, id)).returning();
        log("render.failed", { renderId: id });
        await notifyAssay(failed);
      }
    } catch (e) {
      log("render.poll_error", { renderId: id, code: errorCode(e) });
    }
  }
  return getRenderView(id);
}

async function persistResult(r: Render, url: string) {
  const db = await getDb();
  const completedAt = new Date();
  const { bytes } = await clothsy().fetchResult(url);
  const type = sniffImage(bytes);
  if (!type) throw new Error("RESULT_NOT_IMAGE");
  const stored = await putBlob(bytes, type, { isPublic: r.subjectType === "panel" });
  await db.update(schema.renders).set({
    status: "success", completedAt, persistedAt: new Date(), resultUrl: stored.url, resultContentType: type,
    resultSha256: stored.sha256, hasAiLabel: hasAiLabel(bytes),
  }).where(eq(schema.renders.id, r.id));
  noteCreditsUsed(1);
  log("render.succeeded", { renderId: r.id, ms: r.startedAt ? completedAt.getTime() - r.startedAt.getTime() : null, aiLabel: hasAiLabel(bytes) });
}

export async function pendingCount() {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.renders).where(inArray(schema.renders.status, ["pending", "starting", "queued"]));
  return n;
}

/** What the client sees. Timings are real timestamps; the UI never invents progress. */
export async function getRenderView(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(schema.renders).where(eq(schema.renders.id, id));
  if (!r) return null;
  const [check] = await db.select().from(schema.checks).where(eq(schema.checks.renderId, id));
  const terminal = TERMINAL.has(r.status);
  return {
    id: r.id, kind: r.kind, status: r.status, productId: r.productId, assayId: r.assayId, panelMemberId: r.panelMemberId,
    titleUsed: r.titleUsed, resultUrl: r.resultUrl, hasAiLabel: r.hasAiLabel,
    error: r.errorCode ? { code: r.errorCode, message: r.errorMessage ?? describeError(r.errorCode).message } : null,
    timings: {
      createdAt: r.createdAt.toISOString(), startedAt: r.startedAt?.toISOString() ?? null, acceptedAt: r.acceptedAt?.toISOString() ?? null,
      completedAt: r.completedAt?.toISOString() ?? null,
      renderMs: r.startedAt && r.completedAt ? r.completedAt.getTime() - r.startedAt.getTime() : null,
      queuedMs: r.startedAt ? r.startedAt.getTime() - r.createdAt.getTime() : null,
    },
    check: check ? { streaks: check.streaks, verdict: check.verdict, summary: check.vlm?.summary ?? null, vlmNote: check.vlmNote, model: check.model, createdAt: check.createdAt.toISOString() } : null,
    nextPollMs: terminal ? null : nextPollMs(await pendingCount()),
  };
}
export type RenderView = NonNullable<Awaited<ReturnType<typeof getRenderView>>>;
