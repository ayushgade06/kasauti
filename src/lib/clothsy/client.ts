import "server-only";
import { Clothsy } from "clothsy-ai";
import { env, isMockClothsy } from "@/lib/env";
import { createMockClothsy } from "./mock";

export type TryOnState = { id: string; status: "pending" | "success" | "failed"; resultUrl: string | null; message?: string };

/** The four things Kasauti needs from Clothsy, plus a guarded result download. */
export interface ClothsyPort {
  upload(bytes: Uint8Array, contentType: "image/jpeg" | "image/png"): Promise<{ id: string; expiresAt: Date }>;
  create(p: { personImageId: string; garmentImageId: string; title: string; idempotencyKey: string }): Promise<{ id: string; status: TryOnState["status"] }>;
  retrieve(id: string): Promise<TryOnState>;
  credits(): Promise<number>;
  fetchResult(url: string): Promise<{ bytes: Uint8Array; contentType: string }>;
  readonly mode: "live" | "mock";
}

/** SSRF guard: results are only ever downloaded from Clothsy's own API host over HTTPS. */
export const RESULT_HOST = "api.clothsyai.fabricvton.com";
export function assertResultUrl(url: string) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.hostname !== RESULT_HOST || u.port !== "") throw new Error("RESULT_HOST_NOT_ALLOWED");
  return u;
}

function createLive(): ClothsyPort {
  // The SDK retries 429/500/502/503 and network errors with the same Idempotency-Key and backoff.
  const sdk = new Clothsy({ apiKey: env.CLOTHSY_API_KEY, maxRetries: 3, timeoutMs: 30_000 });
  return {
    mode: "live",
    async upload(bytes, contentType) {
      const r = await sdk.images.upload(bytes, { contentType });
      return { id: r.id, expiresAt: new Date(r.expiresAt) };
    },
    async create(p) {
      const r = await sdk.tryons.create({
        person: { imageId: p.personImageId },
        garment: { imageId: p.garmentImageId },
        title: p.title.slice(0, 120),
        consent: true,
        idempotencyKey: p.idempotencyKey,
      });
      return { id: r.id, status: r.status };
    },
    retrieve: (id) => sdk.tryons.retrieve(id),
    credits: () => sdk.account.credits(),
    async fetchResult(url) {
      const res = await fetch(assertResultUrl(url), { redirect: "error", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`RESULT_DOWNLOAD_${res.status}`);
      return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "image/jpeg" };
    },
  };
}

const g = globalThis as unknown as { __clothsy?: ClothsyPort };
export function clothsy(): ClothsyPort {
  g.__clothsy ??= isMockClothsy ? createMockClothsy() : createLive();
  return g.__clothsy;
}

// ---------- credit guard (cached 60 s) ----------
let creditCache: { at: number; value: number | null } | null = null;
export async function cachedCredits(force = false): Promise<number | null> {
  if (!force && creditCache && Date.now() - creditCache.at < 60_000) return creditCache.value;
  let value: number | null = null;
  try { value = await clothsy().credits(); } catch { value = null; }
  creditCache = { at: Date.now(), value };
  return value;
}
export function noteCreditsUsed(n = 1) {
  if (creditCache?.value != null) creditCache.value -= n;
}
