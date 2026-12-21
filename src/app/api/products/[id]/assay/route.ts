import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle } from "@/lib/http";
import { authorizeRenders } from "@/lib/guard";
import { AssayError, assayRenderCount, startAssay } from "@/lib/kasauti/assay";
import { composeTitle } from "@/lib/kasauti/title";
import { getProduct } from "@/lib/kasauti/queries";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/assay">) => {
  const body = z.object({ panelIds: z.array(z.string()).max(12).optional() }).parse(await req.json().catch(() => ({})));
  const p = await getProduct((await ctx.params).id);
  if (!p) return fail(404, "NOT_FOUND", "Product not found.");
  if (!p.card || !p.cardConfirmed) return fail(409, "NOT_READY", "Confirm the Garment Card first.");
  const db = await getDb();
  const panel = (await db.select({ id: schema.panelMembers.id }).from(schema.panelMembers).where(eq(schema.panelMembers.active, true)))
    .filter((m) => !body.panelIds || body.panelIds.includes(m.id));
  // Reserve the worst case up front (tune A+B + fan-out). Repair renders are on the house.
  await authorizeRenders(req, assayRenderCount(panel.length, composeTitle(p.card).toLowerCase() !== p.brandTitle.toLowerCase()));
  try {
    return NextResponse.json(await startAssay(p.id, body.panelIds), { status: 202 });
  } catch (e) {
    if (e instanceof AssayError) return fail(e.http, e.code, e.message);
    throw e;
  }
});
