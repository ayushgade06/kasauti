import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { getDb, newId, schema } from "@/lib/db";
import { renderValues, startQueued } from "@/lib/render/engine";
import { log } from "@/lib/log";
import { certify } from "./verdict";
import { composeRepairTitle, composeTitle, pickWinner, repairNeeds } from "./title";
import type { TitleVariant } from "./types";

type Render = typeof schema.renders.$inferSelect;
type Check = typeof schema.checks.$inferSelect;

export class AssayError extends Error {
  constructor(public code: string, message: string, public http = 409) { super(message); }
}

/** How many credits an assay will spend at most (2 tune + 1 repair + fan-out). */
export const assayRenderCount = (panelSize: number, titlesDiffer = true) => (titlesDiffer ? 2 : 1) + Math.max(0, panelSize - 1);

export async function startAssay(productId: string, panelIds?: string[]) {
  const db = await getDb();
  const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
  if (!product) throw new AssayError("NOT_FOUND", "Product not found.", 404);
  if (!product.cardConfirmed || !product.card) throw new AssayError("NOT_READY", "Confirm the Garment Card first.");
  if (!product.palette) throw new AssayError("NOT_READY", "The product palette hasn't been measured yet. Open the product page once to measure it.");
  if (product.status === "assaying") throw new AssayError("BUSY", "An assay is already running for this product.");
  const members = (await db.select().from(schema.panelMembers).where(eq(schema.panelMembers.active, true)))
    .filter((m) => (!panelIds || panelIds.includes(m.id)) && m.baseline);
  if (members.length < 1) throw new AssayError("NO_PANEL", "No active panel members with a measured baseline.");
  const reference = members.find((m) => m.isReference) ?? members[0];

  const titles: { variant: "A" | "B"; title: string }[] = [{ variant: "A", title: product.brandTitle }];
  const b = composeTitle(product.card);
  if (b.toLowerCase() !== product.brandTitle.toLowerCase()) titles.push({ variant: "B", title: b });

  const assayId = newId();
  const rows = titles.map((t) => ({ ...renderValues({ kind: "tune", productId, assayId, subject: { type: "panel", panelMemberId: reference.id }, title: t.title }), variant: t.variant }));
  await db.transaction(async (tx) => {
    await tx.insert(schema.assays).values({
      id: assayId, productId, status: "tuning", panelIds: members.map((m) => m.id),
      titleVariants: rows.map((r) => ({ variant: r.variant, title: r.titleUsed, renderId: r.id })),
    });
    await tx.insert(schema.renders).values(rows.map(({ variant: _v, ...r }) => r));
    await tx.update(schema.products).set({ status: "assaying" }).where(eq(schema.products.id, productId));
  });
  log("assay.started", { assayId, productId, panel: members.length, variants: rows.length });
  await startQueued();
  return { assayId, renderIds: rows.map((r) => r.id), plannedRenders: assayRenderCount(members.length, rows.length === 2) };
}

const done = (r: Render) => r.status === "failed" || r.status === "error";

/**
 * Idempotent state machine driven only by DB state. Called after every check is saved and after any
 * terminal render failure. A per-assay advisory lock stops two callers from fanning out twice.
 */
export async function advanceAssay(assayId: string) {
  const db = await getDb();
  const toStart = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${assayId}))`);
    const [a] = await tx.select().from(schema.assays).where(eq(schema.assays.id, assayId));
    if (!a || a.status === "done" || a.status === "aborted") return false;
    const [product] = await tx.select().from(schema.products).where(eq(schema.products.id, a.productId));
    const renders = await tx.select().from(schema.renders).where(eq(schema.renders.assayId, assayId));
    const ids = renders.map((r) => r.id);
    const checks = ids.length ? await tx.select().from(schema.checks).where(inArray(schema.checks.renderId, ids)) : [];
    const checkOf = new Map(checks.map((c) => [c.renderId, c]));
    const settled = (r: Render) => done(r) || (r.status === "success" && checkOf.has(r.id));

    const tuning = renders.filter((r) => r.kind === "tune" || r.kind === "repair");
    if (a.status === "tuning" || a.status === "repairing") {
      if (!tuning.every(settled)) return false;
      const variantOf = new Map(a.titleVariants.map((v) => [v.renderId, v.variant]));
      const cands = tuning.filter((r) => checkOf.has(r.id)).map((r) => {
        const c = checkOf.get(r.id)!;
        return { variant: variantOf.get(r.id) ?? "A", render: r, verdict: c.verdict, streaks: c.streaks, colourDE: c.cv.colourDE, check: c };
      });
      const winner = pickWinner(cands);
      if (!winner) {
        const reason = tuning.find((r) => r.errorMessage)?.errorMessage ?? "The engine couldn't render this product.";
        await tx.update(schema.assays).set({ status: "aborted", finishedAt: new Date(), summary: { outcome: "not_ready", reasons: [reason], readiness: { khara: 0, caution: 0, notFaithful: 0, unchecked: 0, total: 0, reasons: [] } } }).where(eq(schema.assays.id, assayId));
        await tx.update(schema.products).set({ status: product.status === "unsupported" ? "unsupported" : "not_ready", readiness: { khara: 0, caution: 0, notFaithful: 0, unchecked: 0, total: 0, reasons: [reason] } }).where(eq(schema.products.id, a.productId));
        return false;
      }
      // One repair render (Variant C) when the winner fails a repairable streak.
      if (a.status === "tuning" && product.card) {
        const missing = [...(winner.check.vlm?.components ?? []), ...(winner.check.vlm?.key_details ?? [])].filter((x) => x.status === "missing").map((x) => x.name);
        const needs = repairNeeds(winner.streaks, missing);
        if (needs) {
          const title = composeRepairTitle(product.card, needs);
          if (!a.titleVariants.some((v) => v.title.toLowerCase() === title.toLowerCase())) {
            const row = renderValues({ kind: "repair", productId: a.productId, assayId, subject: { type: "panel", panelMemberId: winner.render.panelMemberId! }, title });
            await tx.insert(schema.renders).values(row);
            const variants: TitleVariant[] = [...a.titleVariants, { variant: "C", title, renderId: row.id }];
            await tx.update(schema.assays).set({ status: "repairing", titleVariants: variants }).where(eq(schema.assays.id, assayId));
            return true;
          }
        }
      }
      // Fan out the winning title to everyone else on the panel; the winner fills the reference cell.
      const others = a.panelIds.filter((id) => id !== winner.render.panelMemberId);
      const rows = others.map((pid) => renderValues({ kind: "assay", productId: a.productId, assayId, subject: { type: "panel", panelMemberId: pid }, title: winner.render.titleUsed }));
      if (rows.length) await tx.insert(schema.renders).values(rows);
      await tx.update(schema.assays).set({ status: "fanning_out", titleUsed: winner.render.titleUsed }).where(eq(schema.assays.id, assayId));
      log("assay.fanout", { assayId, winner: winner.variant, renders: rows.length });
      if (rows.length) return true;
      return finish(tx, a, product, [winner.render], checkOf, winner.render.titleUsed);
    }

    if (a.status === "fanning_out" || a.status === "checking") {
      const winnerRender = tuning.find((r) => r.titleUsed === a.titleUsed && checkOf.has(r.id));
      const cells = [...(winnerRender ? [winnerRender] : []), ...renders.filter((r) => r.kind === "assay")];
      if (!cells.every(settled)) return false;
      return finish(tx, a, product, cells, checkOf, a.titleUsed!);
    }
    return false;
  });
  if (toStart) await startQueued();
}

async function finish(
  tx: Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0],
  a: typeof schema.assays.$inferSelect, product: typeof schema.products.$inferSelect,
  cells: Render[], checkOf: Map<string, Check>, title: string,
) {
  const checked = cells.filter((r) => checkOf.has(r.id)).map((r) => checkOf.get(r.id)!);
  const summary = certify(checked);
  await tx.update(schema.assays).set({ status: "done", finishedAt: new Date(), summary }).where(eq(schema.assays.id, a.id));
  const certified = summary.outcome === "certified";
  await tx.update(schema.products).set({
    status: certified ? "certified" : "not_ready",
    readiness: { ...summary.readiness, reasons: summary.reasons },
    tunedTitle: title,
    // Certification turns try-on on in the store; the brand can switch it off. Uncertified pieces never show it.
    storeEnabled: certified,
  }).where(eq(schema.products.id, a.productId));
  log("assay.done", { assayId: a.id, outcome: summary.outcome, checked: checked.length });
  try { revalidateTag("report", "max"); } catch { /* outside a request scope (tests) */ }
  return false;
}

export async function getAssayView(assayId: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.assays).where(eq(schema.assays.id, assayId));
  if (!a) return null;
  const renders = await db.select().from(schema.renders).where(eq(schema.renders.assayId, assayId)).orderBy(schema.renders.createdAt);
  const checks = renders.length ? await db.select().from(schema.checks).where(inArray(schema.checks.renderId, renders.map((r) => r.id))) : [];
  const members = await db.select().from(schema.panelMembers).where(inArray(schema.panelMembers.id, a.panelIds.length ? a.panelIds : ["-"]));
  return { assay: a, renders, checks, members };
}

export async function latestAssayFor(productId: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.assays).where(and(eq(schema.assays.productId, productId))).orderBy(sql`${schema.assays.startedAt} desc`).limit(1);
  return a ?? null;
}
