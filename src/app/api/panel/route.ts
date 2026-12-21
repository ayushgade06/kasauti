import { NextResponse } from "next/server";
import { ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, newId, schema } from "@/lib/db";
import { fail, handle, readImage } from "@/lib/http";
import { isAdmin } from "@/lib/session";
import { putBlob } from "@/lib/storage";
import { listPanel, panelView } from "@/lib/kasauti/queries";

export const GET = handle(async () => NextResponse.json(await listPanel()));

const Fields = z.object({
  alias: z.string().trim().min(1).max(24),
  mst: z.coerce.number().int().min(1).max(10),
  bodyDescriptor: z.string().trim().min(2).max(80),
  consentRef: z.string().trim().min(2).max(80),
  consentSignedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adultConfirmed: z.literal("true"),
  isReference: z.enum(["true", "false"]).default("false"),
  isJudgeSample: z.enum(["true", "false"]).default("false"),
  mstSelfReported: z.enum(["true", "false"]).default("true"),
  sourceUrl: z.url({ protocol: /^https$/ }).max(300).optional(),
});

/** Add a consenting adult to the reference panel. Consent fields are mandatory (F6). Admin only. */
export const POST = handle(async (req: Request) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Only the admin can change the reference panel.");
  const form = await req.formData();
  const f = Fields.parse(Object.fromEntries(["alias", "mst", "bodyDescriptor", "consentRef", "consentSignedAt", "adultConfirmed", "isReference", "isJudgeSample", "mstSelfReported", "sourceUrl"].map((k) => [k, form.get(k) ?? undefined])));
  const img = await readImage(form.get("photo"), { minSide: 768 });
  const stored = await putBlob(img.bytes, img.contentType);
  const db = await getDb();
  const id = newId();
  const [row] = await db.transaction(async (tx) => {
    if (f.isReference === "true") await tx.update(schema.panelMembers).set({ isReference: false }).where(ne(schema.panelMembers.id, id));
    return tx.insert(schema.panelMembers).values({
      id, alias: f.alias, photoUrl: stored.url, mst: f.mst, bodyDescriptor: f.bodyDescriptor, consentRef: f.consentRef,
      consentSignedAt: f.consentSignedAt, isReference: f.isReference === "true", isJudgeSample: f.isJudgeSample === "true",
      mstSelfReported: f.mstSelfReported === "true", sourceUrl: f.sourceUrl ?? null,
    }).returning();
  });
  return NextResponse.json({ member: panelView(row) }, { status: 201 });
});
