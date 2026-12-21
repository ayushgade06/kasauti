import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { totalSpent } from "@/lib/claude/budget";
import { buildReport } from "./report";

/** The report, computed live from the database and cached for a few minutes (revalidated on certification). */
export async function getReport() {
  "use cache";
  cacheLife("minutes");
  cacheTag("report");
  const db = await getDb();
  const [products, panel, assays, renders, checks, labels, spent] = await Promise.all([
    db.select().from(schema.products), db.select().from(schema.panelMembers), db.select().from(schema.assays),
    db.select().from(schema.renders), db.select().from(schema.checks), db.select().from(schema.labels), totalSpent(),
  ]);
  return buildReport({
    products: products.map((p) => ({ id: p.id, name: p.name, garmentType: p.card?.garment_type ?? null, status: p.status })),
    panel: panel.map((m) => ({ id: m.id, alias: m.alias, mst: m.mst, bodyDescriptor: m.bodyDescriptor })),
    assays, renders, checks, labels, spentUsd: spent,
  });
}
