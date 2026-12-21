import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export type ProductRow = typeof schema.products.$inferSelect;
export type PanelRow = typeof schema.panelMembers.$inferSelect;

export const productView = (p: ProductRow) => ({
  id: p.id, slug: p.slug, name: p.name, brandTitle: p.brandTitle, imageUrl: p.imageUrl, imageW: p.imageW, imageH: p.imageH,
  occasionTags: p.occasionTags, priceInr: p.priceInr, status: p.status, readiness: p.readiness, storeEnabled: p.storeEnabled,
  sourceUrl: p.sourceUrl, card: p.card, cardConfirmed: p.cardConfirmed, hasPalette: !!p.palette, tunedTitle: p.tunedTitle, createdAt: p.createdAt.toISOString(),
});
export type ProductView = ReturnType<typeof productView>;

/** Public panel view: alias, self-reported MST and self-described body only. No consent details. */
export const panelView = (m: PanelRow) => ({
  id: m.id, alias: m.alias, photoUrl: m.photoUrl, mst: m.mst, mstSelfReported: m.mstSelfReported, sourceUrl: m.sourceUrl, bodyDescriptor: m.bodyDescriptor,
  isReference: m.isReference, isJudgeSample: m.isJudgeSample, active: m.active, hasBaseline: !!m.baseline,
});
export type PanelView = ReturnType<typeof panelView>;

export async function listProducts(f: { status?: ProductRow["status"]; occasion?: string; storeOnly?: boolean } = {}) {
  const db = await getDb();
  const where = [
    f.status ? eq(schema.products.status, f.status) : undefined,
    f.occasion ? sql`${f.occasion} = any(${schema.products.occasionTags})` : undefined,
  ].filter(Boolean);
  const rows = await db.select().from(schema.products).where(where.length ? and(...where) : undefined).orderBy(asc(schema.products.createdAt));
  return rows.map(productView);
}

export async function getProduct(idOrSlug: string) {
  const db = await getDb();
  const [p] = await db.select().from(schema.products).where(sql`${schema.products.id} = ${idOrSlug} or ${schema.products.slug} = ${idOrSlug}`);
  return p ?? null;
}

export async function listPanel(activeOnly = false) {
  const db = await getDb();
  const rows = await db.select().from(schema.panelMembers).where(activeOnly ? eq(schema.panelMembers.active, true) : undefined).orderBy(asc(schema.panelMembers.createdAt));
  return rows.map(panelView);
}

/** Ledger: every product × panel member, the latest assay's render + check per cell. */
export async function ledger() {
  const db = await getDb();
  const [products, panel] = await Promise.all([listProducts(), listPanel()]);
  const assays = await db.selectDistinctOn([schema.assays.productId]).from(schema.assays).orderBy(schema.assays.productId, desc(schema.assays.startedAt));
  const assayIds = assays.map((a) => a.id);
  const renders = assayIds.length ? await db.select().from(schema.renders).where(inArray(schema.renders.assayId, assayIds)) : [];
  const checks = renders.length ? await db.select().from(schema.checks).where(inArray(schema.checks.renderId, renders.map((r) => r.id))) : [];
  const checkOf = new Map(checks.map((c) => [c.renderId, c]));
  const cells: Record<string, Record<string, { renderId: string; status: string; resultUrl: string | null; verdict: string | null; streaks: unknown }>> = {};
  for (const a of assays) {
    const row: (typeof cells)[string] = {};
    for (const r of renders.filter((x) => x.assayId === a.id)) {
      const isCell = r.kind === "assay" || r.titleUsed === a.titleUsed;
      if (!isCell || !r.panelMemberId) continue;
      const c = checkOf.get(r.id);
      row[r.panelMemberId] = { renderId: r.id, status: r.status, resultUrl: r.resultUrl, verdict: c?.verdict ?? null, streaks: c?.streaks ?? null };
    }
    cells[a.productId] = row;
  }
  return { products, panel, cells, assays: Object.fromEntries(assays.map((a) => [a.productId, { id: a.id, status: a.status, titleUsed: a.titleUsed }])) };
}

/** The recorded sample for the store: the judge-sample member's stored try-on from the latest finished assay. */
export async function recordedSample(productId: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.assays)
    .where(and(eq(schema.assays.productId, productId), eq(schema.assays.status, "done"))).orderBy(desc(schema.assays.startedAt)).limit(1);
  if (!a?.titleUsed) return null;
  const rows = await db.select({ r: schema.renders, m: schema.panelMembers }).from(schema.renders)
    .innerJoin(schema.panelMembers, eq(schema.renders.panelMemberId, schema.panelMembers.id))
    .where(and(eq(schema.renders.assayId, a.id), eq(schema.renders.status, "success"), eq(schema.renders.titleUsed, a.titleUsed)));
  const pick = rows.find((x) => x.m.isJudgeSample) ?? rows[0];
  if (!pick) return null;
  const [check] = await db.select().from(schema.checks).where(eq(schema.checks.renderId, pick.r.id));
  if (!check) return null;
  return {
    alias: pick.m.alias, personUrl: pick.m.photoUrl, resultUrl: pick.r.resultUrl!, renderMs: pick.r.startedAt && pick.r.completedAt ? pick.r.completedAt.getTime() - pick.r.startedAt.getTime() : null,
    verdict: check.verdict, streaks: check.streaks, summary: check.vlm?.summary ?? null, recordedAt: pick.r.completedAt?.toISOString() ?? null,
  };
}
export type RecordedSample = NonNullable<Awaited<ReturnType<typeof recordedSample>>>;

/** The assay chosen for public replay, or the most recent finished one. */
export async function replayAssay() {
  const db = await getDb();
  const [a] = await db.select({ id: schema.assays.id, productId: schema.assays.productId }).from(schema.assays)
    .where(eq(schema.assays.status, "done")).orderBy(desc(schema.assays.isReplayPick), desc(schema.assays.startedAt)).limit(1);
  if (!a) return null;
  const p = await getProduct(a.productId);
  return p ? { assayId: a.id, product: productView(p) } : null;
}
