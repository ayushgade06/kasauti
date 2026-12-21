import type { ClothsyPort, TryOnState } from "./client";

/**
 * DEV/TEST ONLY. Deterministic fake Clothsy: 3–8 s latency, idempotent creates, and a start counter that
 * throws when more than 12 try-ons start in 60 s so tests catch rate-limit bugs. env.ts forbids it in production.
 * The "result" is the person photo with Clothsy's XMP AI label inserted, so persistence and CV can be exercised.
 */
export type MockClothsy = ClothsyPort & {
  starts: number[];
  failNextCreates: number;
  createCalls: { key: string }[];
  credits_: number;
};

const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';

export function withXmp(bytes: Uint8Array): Uint8Array {
  const payload = Buffer.concat([Buffer.from("http://ns.adobe.com/xap/1.0/\0"), Buffer.from(XMP)]);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const len = payload.length + 2;
    const seg = Buffer.concat([Buffer.from([0xff, 0xe1, len >> 8, len & 0xff]), payload]);
    return new Uint8Array(Buffer.concat([Buffer.from(bytes.subarray(0, 2)), seg, Buffer.from(bytes.subarray(2))]));
  }
  return new Uint8Array(Buffer.concat([Buffer.from(bytes), payload])); // PNG: trailing bytes after IEND are ignored by decoders
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function createMockClothsy(): MockClothsy {
  const images = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const tryons = new Map<string, { person: string; createdAt: number; latency: number; key: string }>();
  const byKey = new Map<string, string>();
  const self: MockClothsy = {
    mode: "mock",
    starts: [],
    failNextCreates: 0,
    createCalls: [],
    credits_: 100,
    async upload(bytes, contentType) {
      const id = `img_mock_${crypto.randomUUID()}`;
      images.set(id, { bytes, contentType });
      return { id, expiresAt: new Date(Date.now() + 24 * 3600_000) };
    },
    async create(p) {
      self.createCalls.push({ key: p.idempotencyKey });
      const existing = byKey.get(p.idempotencyKey);
      if (existing) return { id: existing, status: "pending" };
      if (self.failNextCreates > 0) {
        self.failNextCreates--;
        throw Object.assign(new Error("Service unavailable (mock)"), { code: "UNAVAILABLE", status: 503 });
      }
      if (!images.has(p.personImageId) || !images.has(p.garmentImageId))
        throw Object.assign(new Error("Unknown image id (mock)"), { code: "INVALID_IMAGE_ID", status: 400 });
      const now = Date.now();
      self.starts = self.starts.filter((t) => now - t < 60_000);
      if (self.starts.length >= 12) throw Object.assign(new Error("MOCK: more than 12 starts in 60 s"), { code: "RATE_LIMITED", status: 429 });
      self.starts.push(now);
      const id = `tryon_mock_${crypto.randomUUID()}`;
      tryons.set(id, { person: p.personImageId, createdAt: now, latency: 3000 + (hash(p.idempotencyKey) % 5000), key: p.idempotencyKey });
      byKey.set(p.idempotencyKey, id);
      return { id, status: "pending" };
    },
    async retrieve(id): Promise<TryOnState> {
      const t = tryons.get(id);
      if (!t) throw Object.assign(new Error("Not found (mock)"), { code: "NOT_FOUND", status: 404 });
      if (Date.now() - t.createdAt < t.latency) return { id, status: "pending", resultUrl: null };
      return { id, status: "success", resultUrl: `https://mock.clothsy.invalid/i/${id}` };
    },
    async credits() { return self.credits_; },
    async fetchResult(url) {
      const t = tryons.get(url.split("/").pop() ?? "");
      const img = t && images.get(t.person);
      if (!img) throw new Error("RESULT_DOWNLOAD_404");
      return { bytes: withXmp(img.bytes), contentType: img.contentType };
    },
  };
  return self;
}
