import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb, newId, schema } from "@/lib/db";

export const sha256Hex = async (bytes: Uint8Array) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", bytes as BufferSource)).toString("hex");

/** Store bytes exactly as given (no re-encoding: keeps Clothsy's AI label intact). Returns a served URL. */
export async function putBlob(bytes: Uint8Array, contentType: string, opts: { isPublic?: boolean } = {}) {
  const db = await getDb();
  const id = `${newId()}.${contentType === "image/png" ? "png" : "jpg"}`;
  const sha256 = await sha256Hex(bytes);
  await db.insert(schema.blobs).values({ id, contentType, bytes: Buffer.from(bytes), sha256, isPublic: opts.isPublic ?? true });
  return { url: `/api/blob/${id}`, sha256 };
}

export const blobIdFromUrl = (url: string | null | undefined) => url?.match(/\/api\/blob\/([^/?#]+)/)?.[1] ?? null;

export async function getBlobBytes(url: string) {
  const id = blobIdFromUrl(url);
  if (!id) return null;
  const db = await getDb();
  const [row] = await db.select().from(schema.blobs).where(eq(schema.blobs.id, id));
  return row ? { bytes: new Uint8Array(row.bytes), contentType: row.contentType } : null;
}

export async function deleteBlobs(urls: (string | null | undefined)[]) {
  const ids = urls.map(blobIdFromUrl).filter((x): x is string => !!x);
  if (!ids.length) return;
  const db = await getDb();
  await db.delete(schema.blobs).where(inArray(schema.blobs.id, ids));
}

export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  return null;
}

/** Clothsy embeds XMP DigitalSourceType=compositeWithTrainedAlgorithmicMedia in every result. */
export function hasAiLabel(bytes: Uint8Array) {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes("compositeWithTrainedAlgorithmicMedia");
}
