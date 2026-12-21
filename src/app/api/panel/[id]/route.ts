import { NextResponse } from "next/server";
import { eq, ne, and } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { isAdmin } from "@/lib/session";
import { deleteBlobs } from "@/lib/storage";
import { panelView } from "@/lib/kasauti/queries";

const Patch = z.object({
  alias: z.string().trim().min(1).max(24).optional(),
  mst: z.number().int().min(1).max(10).optional(),
  bodyDescriptor: z.string().trim().min(2).max(80).optional(),
  isReference: z.boolean().optional(),
  isJudgeSample: z.boolean().optional(),
  active: z.boolean().optional(),
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/panel/[id]">) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Only the admin can change the reference panel.");
  const id = (await ctx.params).id;
  const body = await readJson(req, Patch);
  const db = await getDb();
  if (body.isReference) await db.update(schema.panelMembers).set({ isReference: false }).where(and(ne(schema.panelMembers.id, id)));
  const [row] = await db.update(schema.panelMembers).set(body).where(eq(schema.panelMembers.id, id)).returning();
  if (!row) return fail(404, "NOT_FOUND", "Panel member not found.");
  return NextResponse.json({ member: panelView(row) });
});

/** Withdrawal of consent: the photo, every render of this person and their stored images are deleted. */
export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/panel/[id]">) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Only the admin can change the reference panel.");
  const id = (await ctx.params).id;
  const db = await getDb();
  const [m] = await db.select().from(schema.panelMembers).where(eq(schema.panelMembers.id, id));
  if (!m) return fail(404, "NOT_FOUND", "Panel member not found.");
  const renders = await db.select({ url: schema.renders.resultUrl }).from(schema.renders).where(eq(schema.renders.panelMemberId, id));
  await deleteBlobs([m.photoUrl, ...renders.map((r) => r.url)]);
  await db.delete(schema.panelMembers).where(eq(schema.panelMembers.id, id)); // renders + checks cascade
  return new Response(null, { status: 204 });
});
