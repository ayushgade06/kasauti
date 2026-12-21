import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { getActor } from "@/lib/session";
import { PaletteSchema } from "@/lib/kasauti/types";

/** The product palette is measured in the browser (k-means in CIELAB) and stored here. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/palette">) => {
  const actor = await getActor(req);
  if (actor.kind === "public") return fail(401, "UNAUTHORIZED", "Sign in as admin or redeem a judge code.");
  const { palette } = await readJson(req, z.object({ palette: PaletteSchema }));
  const db = await getDb();
  const rows = await db.update(schema.products).set({ palette }).where(eq(schema.products.id, (await ctx.params).id)).returning({ id: schema.products.id });
  if (!rows.length) return fail(404, "NOT_FOUND", "Product not found.");
  return new Response(null, { status: 204 });
});
