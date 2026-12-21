import { unstable_rethrow } from "next/navigation";
import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { log } from "@/lib/log";
import { sniffImage } from "@/lib/storage";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public hint?: string) { super(message); }
}

export const fail = (status: number, code: string, message: string, hint?: string) =>
  NextResponse.json({ error: { code, message, ...(hint ? { hint } : {}) } }, { status });

/** Wrap a handler: typed errors become `{ error: { code, message, hint? } }`; anything else is a logged 500 with no internals. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      unstable_rethrow(e); // let Next.js prerender bail-outs and redirects through
      if (e instanceof HttpError) return fail(e.status, e.code, e.message, e.hint);
      if (e && typeof e === "object" && "code" in e && "http" in e && "message" in e)
        return fail((e as { http: number }).http, String((e as { code: string }).code), String((e as unknown as Error).message));
      if (e instanceof z.ZodError) return fail(400, "INVALID_INPUT", "Some fields are missing or invalid.", e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).slice(0, 3).join("; "));
      log("http.error", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
      return fail(500, "INTERNAL", "Something went wrong on our side.");
    }
  };
}

export async function readJson<T>(req: Request, schema: z.ZodType<T>) {
  let body: unknown;
  try { body = await req.json(); } catch { throw new HttpError(400, "INVALID_JSON", "Request body must be JSON."); }
  return schema.parse(body);
}

/** Validate an uploaded photo: magic bytes (JPEG/PNG only), ≤ 4 MB, 512–2048 px. Never re-encodes. */
export async function readImage(file: FormDataEntryValue | null, { minSide = 512, maxSide = 2048 } = {}) {
  if (!(file instanceof Blob)) throw new HttpError(400, "IMAGE_REQUIRED", "Please attach a photo.");
  if (file.size > 4 * 1024 * 1024) throw new HttpError(413, "IMAGE_TOO_LARGE", "That photo is larger than 4 MB.", "The app resizes photos automatically; try again from the upload button.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = sniffImage(bytes);
  if (!contentType) throw new HttpError(400, "UNSUPPORTED_IMAGE", "Please use a JPEG or PNG photo.");
  const meta = await sharp(bytes).metadata();
  const w = meta.width ?? 0, h = meta.height ?? 0;
  if (Math.max(w, h) < minSide || Math.max(w, h) > maxSide) throw new HttpError(400, "IMAGE_SIZE", `Photo must be between ${minSide} and ${maxSide} px on its long edge.`);
  return { bytes, contentType, w, h };
}
