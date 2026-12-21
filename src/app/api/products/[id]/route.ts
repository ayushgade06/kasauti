import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { getActor } from "@/lib/session";
import { getProduct, productView } from "@/lib/kasauti/queries";
import { latestAssayFor } from "@/lib/kasauti/assay";
import { GarmentCardSchema, OCCASIONS } from "@/lib/kasauti/types";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/products/[id]">) => {
  const p = await getProduct((await ctx.params).id);
  if (!p) return fail(404, "NOT_FOUND", "Product not found.");
  const assay = await latestAssayFor(p.id);
  return NextResponse.json({ product: productView(p), assay: assay ? { id: assay.id, status: assay.status, summary: assay.summary, titleUsed: assay.titleUsed } : null });
});

const Patch = z.object({
  card: GarmentCardSchema.optional(),
  cardConfirmed: z.boolean().optional(),
  storeEnabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  brandTitle: z.string().trim().min(2).max(120).optional(),
  occasionTags: z.array(z.enum(OCCASIONS)).max(5).optional(),
  priceInr: z.number().int().min(0).nullable().optional(),
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]">) => {
  const actor = await getActor(req);
  if (actor.kind === "public") return fail(401, "UNAUTHORIZED", "Sign in as admin or redeem a judge code.");
  const body = await readJson(req, Patch);
  const p = await getProduct((await ctx.params).id);
  if (!p) return fail(404, "NOT_FOUND", "Product not found.");
  if (body.storeEnabled === true && p.status !== "certified") return fail(409, "NOT_CERTIFIED", "Only certified products can offer try-on in the store.");
  if (p.status === "assaying" && (body.card || body.cardConfirmed !== undefined)) return fail(409, "BUSY", "The card can't change while an assay is running.");
  const card = body.card ?? p.card;
  if (body.cardConfirmed && !card) return fail(409, "NO_CARD", "Fill in the Garment Card before confirming it.");
  // Changing what "faithful" means invalidates certification: the product must be assayed again.
  const changingDefinition = !!body.card || (body.brandTitle !== undefined && body.brandTitle !== p.brandTitle);
  let status = p.status, storeEnabled = body.storeEnabled ?? p.storeEnabled, cardConfirmed = body.cardConfirmed ?? p.cardConfirmed;
  if (changingDefinition) { status = "draft"; storeEnabled = false; cardConfirmed = body.cardConfirmed ?? false; }
  if (cardConfirmed && status === "draft") status = "ready";
  if (!cardConfirmed && status === "ready") status = "draft";
  const db = await getDb();
  const [row] = await db.update(schema.products).set({ ...body, card, status, storeEnabled, cardConfirmed })
    .where(eq(schema.products.id, p.id)).returning();
  return NextResponse.json({ product: productView(row) });
});
