import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { isAdmin } from "@/lib/session";
import { fail, handle } from "@/lib/http";
import { getAssayView } from "@/lib/kasauti/assay";
import { panelView } from "@/lib/kasauti/queries";
import { getRenderView } from "@/lib/render/engine";

/** Assay state. `?replay=1` reads stored data only: no Clothsy or Claude calls are ever made from here. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/assays/[id]">) => {
  const v = await getAssayView((await ctx.params).id);
  if (!v) return fail(404, "NOT_FOUND", "Assay not found.");
  const renders = (await Promise.all(v.renders.map((r) => getRenderView(r.id)))).filter(Boolean);
  return NextResponse.json({ assay: v.assay, renders, panel: v.members.map(panelView) });
});

/** Admin: mark this finished assay as the one judges and visitors can replay (exactly one at a time). */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/assays/[id]">) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Admin only.");
  const id = (await ctx.params).id;
  const db = await getDb();
  const [a] = await db.select({ status: schema.assays.status }).from(schema.assays).where(eq(schema.assays.id, id));
  if (!a) return fail(404, "NOT_FOUND", "Assay not found.");
  if (a.status !== "done") return fail(409, "NOT_DONE", "Only finished assays can be replayed.");
  await db.transaction(async (tx) => {
    await tx.update(schema.assays).set({ isReplayPick: false }).where(eq(schema.assays.isReplayPick, true));
    await tx.update(schema.assays).set({ isReplayPick: true }).where(eq(schema.assays.id, id));
  });
  return new Response(null, { status: 204 });
});
