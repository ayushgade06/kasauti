import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, schema } from "@/lib/db";
import { fail, handle, readImage } from "@/lib/http";
import { getActor } from "@/lib/session";
import { putBlob } from "@/lib/storage";
import { listProducts, productView } from "@/lib/kasauti/queries";
import { OCCASIONS } from "@/lib/kasauti/types";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const status = z.enum(["draft", "ready", "assaying", "certified", "not_ready", "unsupported"]).optional().parse(u.searchParams.get("status") ?? undefined);
  const occasion = z.enum(OCCASIONS).optional().parse(u.searchParams.get("occasion") ?? undefined);
  return NextResponse.json(await listProducts({ status, occasion }));
});

const Fields = z.object({
  name: z.string().trim().min(2).max(80),
  brandTitle: z.string().trim().min(2).max(120),
  occasionTags: z.array(z.enum(OCCASIONS)).max(5),
  priceInr: z.coerce.number().int().min(0).max(10_000_000).optional(),
  sourceUrl: z.url({ protocol: /^https$/ }).max(300).optional(),
});

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

export const POST = handle(async (req: Request) => {
  const actor = await getActor(req);
  if (actor.kind === "public") return fail(401, "UNAUTHORIZED", "Sign in as admin or redeem a judge code to add products.");
  const form = await req.formData();
  const f = Fields.parse({
    name: form.get("name"), brandTitle: form.get("brandTitle"),
    occasionTags: String(form.get("occasionTags") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    priceInr: form.get("priceInr") || undefined,
    sourceUrl: form.get("sourceUrl") || undefined,
  });
  const img = await readImage(form.get("image"));
  const stored = await putBlob(img.bytes, img.contentType);
  const db = await getDb();
  const id = newId();
  const [row] = await db.insert(schema.products).values({
    id, slug: `${slugify(f.name)}-${id.slice(0, 4)}`, name: f.name, brandTitle: f.brandTitle, occasionTags: f.occasionTags,
    priceInr: f.priceInr ?? null, sourceUrl: f.sourceUrl ?? null, imageUrl: stored.url, imageW: img.w, imageH: img.h,
  }).returning();
  return NextResponse.json({ product: productView(row) }, { status: 201 });
});
