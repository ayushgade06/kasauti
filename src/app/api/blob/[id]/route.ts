import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/** Serves stored images byte-for-byte (the Clothsy AI label stays inside result files). */
export async function GET(_req: Request, ctx: RouteContext<"/api/blob/[id]">) {
  const { id } = await ctx.params;
  const db = await getDb();
  const [row] = await db.select().from(schema.blobs).where(eq(schema.blobs.id, id));
  if (!row) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": row.contentType,
      // Shopper results can be deleted at any time, so they are never cached by shared caches.
      "Cache-Control": row.isPublic ? "public, max-age=86400, stale-while-revalidate=604800" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ETag: `"${row.sha256}"`,
    },
  });
}
