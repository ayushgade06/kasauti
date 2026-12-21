import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { authorizeRenders } from "@/lib/guard";
import { getActor } from "@/lib/session";
import { createRender, getRenderView } from "@/lib/render/engine";
import { getProduct } from "@/lib/kasauti/queries";

const Body = z.object({
  productId: z.string().min(1),
  subject: z.discriminatedUnion("type", [z.object({ type: z.literal("panel"), panelMemberId: z.string().min(1) }), z.object({ type: z.literal("shopper") })]),
});

/** One render. Shopper renders: certified + enabled products only, with consent; they use the tuned title. */
export const POST = handle(async (req: Request) => {
  const body = await readJson(req, Body);
  const product = await getProduct(body.productId);
  if (!product) return fail(404, "NOT_FOUND", "Product not found.");
  const pre = await getActor(req);
  if (body.subject.type === "shopper") {
    if (product.status !== "certified" || !product.storeEnabled)
      return fail(409, "NOT_CERTIFIED", "Try-on isn't faithful for this piece yet.");
    if (!pre.session?.consentedAt) return fail(403, "CONSENT_REQUIRED", "Please agree to the consent statement first.");
    if (!pre.session.clothsyPersonImageId) return fail(409, "PHOTO_REQUIRED", "Add your photo first.");
  } else {
    if (pre.kind !== "admin") return fail(401, "UNAUTHORIZED", "Panel renders run through an assay.");
    const db = await getDb();
    const [m] = await db.select({ id: schema.panelMembers.id }).from(schema.panelMembers).where(eq(schema.panelMembers.id, body.subject.panelMemberId));
    if (!m) return fail(404, "NOT_FOUND", "Panel member not found.");
  }
  await authorizeRenders(req, 1);
  const subject = body.subject.type === "shopper" ? { type: "shopper" as const, sessionId: pre.session!.id } : body.subject;
  const row = await createRender({
    kind: body.subject.type === "shopper" ? "shopper" : "spike", productId: product.id, subject,
    title: product.tunedTitle ?? product.brandTitle,
  });
  const view = await getRenderView(row.id);
  return NextResponse.json({ renderId: row.id, status: view?.status, nextPollMs: view?.nextPollMs }, { status: 202 });
});
