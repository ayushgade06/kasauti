import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { hashCode, isAdmin } from "@/lib/session";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Admin: mint a judge code. The plain code is returned once; only its hash is stored. */
export const POST = handle(async (req: Request) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Admin only.");
  const b = await readJson(req, z.object({ label: z.string().trim().min(1).max(40), quota: z.number().int().min(1).max(40).default(12), expiresAt: z.coerce.date().default(new Date("2027-01-10T00:00:00Z")) }));
  const rand = crypto.getRandomValues(new Uint8Array(8));
  const code = `KHARA-${[...rand].map((x) => ALPHABET[x % ALPHABET.length]).join("")}`;
  const db = await getDb();
  await db.insert(schema.judgeCodes).values({ id: newId(), codeHash: await hashCode(code), label: b.label, quota: b.quota, expiresAt: b.expiresAt });
  return NextResponse.json({ code, label: b.label, quota: b.quota, expiresAt: b.expiresAt }, { status: 201 });
});
