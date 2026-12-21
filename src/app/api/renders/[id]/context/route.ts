import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fail, handle } from "@/lib/http";
import { getActor } from "@/lib/session";

/** What the browser needs to measure a panel render: the card, the product palette and the person's numeric baseline. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/renders/[id]/context">) => {
  const actor = await getActor(req);
  if (actor.kind === "public") return fail(401, "UNAUTHORIZED", "Admin or judge only.");
  const db = await getDb();
  const [r] = await db.select().from(schema.renders).where(eq(schema.renders.id, (await ctx.params).id));
  if (!r || !r.panelMemberId) return fail(404, "NOT_FOUND", "Panel render not found.");
  const [[p], [m]] = await Promise.all([
    db.select({ card: schema.products.card, palette: schema.products.palette }).from(schema.products).where(eq(schema.products.id, r.productId)),
    db.select({ baseline: schema.panelMembers.baseline }).from(schema.panelMembers).where(eq(schema.panelMembers.id, r.panelMemberId)),
  ]);
  return NextResponse.json({ card: p?.card, palette: p?.palette, baseline: m?.baseline }, { headers: { "Cache-Control": "private, no-store" } });
});
