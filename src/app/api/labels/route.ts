import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { fail, handle, readJson } from "@/lib/http";
import { isAdmin } from "@/lib/session";
import { STREAK_IDS } from "@/lib/kasauti/types";

/** Human calibration label for a render (Part 22.4). Admin only; labelled blind to the verdict in the UI. */
export const POST = handle(async (req: Request) => {
  if (!(await isAdmin(req))) return fail(401, "UNAUTHORIZED", "Admin only.");
  const b = await readJson(req, z.object({ renderId: z.string(), label: z.enum(["faithful", "minor", "unfaithful"]), streakFlags: z.array(z.enum(STREAK_IDS)).default([]) }));
  const db = await getDb();
  await db.insert(schema.labels).values({ renderId: b.renderId, label: b.label, streakFlags: b.streakFlags })
    .onConflictDoUpdate({ target: schema.labels.renderId, set: { label: b.label, streakFlags: b.streakFlags, labeledAt: new Date() } });
  revalidateTag("report", "max");
  return new Response(null, { status: 204 });
});
