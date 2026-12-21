import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { isAdmin } from "@/lib/session";
import { PersonBaselineSchema } from "@/lib/kasauti/types";

/** Numeric CV baseline measured in the browser (no images, no embeddings). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/panel/[id]/baseline">) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Only the admin can change the reference panel.");
  const { baseline } = await readJson(req, z.object({ baseline: PersonBaselineSchema }));
  const db = await getDb();
  const rows = await db.update(schema.panelMembers).set({ baseline }).where(eq(schema.panelMembers.id, (await ctx.params).id)).returning({ id: schema.panelMembers.id });
  if (!rows.length) return fail(404, "NOT_FOUND", "Panel member not found.");
  return new Response(null, { status: 204 });
});
