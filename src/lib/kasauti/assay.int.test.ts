/**
 * End-to-end assay on the mock engine + in-memory Postgres: product → panel → tune → fan-out → checks → certification.
 * Vision numbers are supplied directly (the browser measures them in production). No credits, no Claude.
 */
import { beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";

process.env.DATABASE_URL = "pglite:memory";
process.env.CLOTHSY_MODE = "mock";
process.env.KASAUTI_VLM_MODE = "mock";

const { getDb, schema, newId } = await import("@/lib/db");
const { putBlob } = await import("@/lib/storage");
const { startAssay, getAssayView } = await import("./assay");
const { pollRender, startQueued } = await import("@/lib/render/engine");
const { runCheck } = await import("./check");
const { clothsy } = await import("@/lib/clothsy/client");
import type { CheckCv, GarmentCard, PersonBaseline } from "./types";
import { eq } from "drizzle-orm";

const jpeg = (r: number, g: number, b: number) => sharp({ create: { width: 600, height: 800, channels: 3, background: { r, g, b } } }).jpeg().toBuffer().then((x) => new Uint8Array(x));
const card: GarmentCard = {
  garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"], primary_colours: [{ name: "maroon", approx_hex: "#7a1f2b" }],
  fabric_guess: "silk", length: "floor", sleeve: "elbow", neckline: "round", closure: "hooks", fit: "flared", key_details: [], notes: "",
};
const baseline: PersonBaseline = { itaFace: 30, itaBody: 28, shoulderPx: 200, waistRatio: 0.8, hipRatio: 0.95, head: null, box: { x: 0.2, y: 0.05, w: 0.6, h: 0.9 }, w: 600, h: 800 };
const cv = (over: Partial<CheckCv> = {}): CheckCv => ({ colourDE: 4, itaIn: 30, itaOut: 31, dITA: 1, waistRatio: 1, hipRatio: 1.2, ssim: 0.9, resultPalette: null, resultBox: null, cvMs: 100, ...over });

async function drive(assayId: string, cvFor: (memberId: string) => CheckCv, timeoutMs = 60_000) {
  const t0 = Date.now();
  const checked = new Set<string>();
  while (Date.now() - t0 < timeoutMs) {
    await startQueued();
    const v = (await getAssayView(assayId))!;
    if (v.assay.status === "done" || v.assay.status === "aborted") return v;
    for (const r of v.renders) {
      if (r.status === "success" && !checked.has(r.id)) { checked.add(r.id); await runCheck(r.id, cvFor(r.panelMemberId!)); }
      else if (r.status === "pending" || r.status === "starting") await pollRender(r.id);
    }
    await new Promise((res) => setTimeout(res, 600));
  }
  throw new Error("assay did not finish");
}

let productId = "";
const members: string[] = [];

beforeAll(async () => {
  const db = await getDb();
  const img = await putBlob(await jpeg(122, 31, 43), "image/jpeg", { isPublic: true });
  productId = newId();
  await db.insert(schema.products).values({
    id: productId, slug: "maroon-lehenga", name: "Maroon lehenga", brandTitle: "Royal Maroon Bridal Lehenga", imageUrl: img.url, imageW: 600, imageH: 800,
    card, cardConfirmed: true, status: "ready", palette: [{ L: 30, a: 40, b: 15, weight: 1 }],
  });
  for (const [i, alias] of ["Panel A", "Panel B", "Panel C", "Panel D"].entries()) {
    const p = await putBlob(await jpeg(200 - i * 40, 160 - i * 30, 140 - i * 30), "image/jpeg", { isPublic: true });
    const id = newId();
    members.push(id);
    await db.insert(schema.panelMembers).values({
      id, alias, photoUrl: p.url, mst: 2 + i * 2, bodyDescriptor: "test", consentRef: `T-${i}`, consentSignedAt: "2026-12-01", isReference: i === 0, baseline,
    });
  }
}, 60_000);

describe("assay pipeline (mock engine)", () => {
  it("certifies a faithful piece on 4 bodies and never exceeds the start rate", async () => {
    const { assayId } = await startAssay(productId);
    const v = await drive(assayId, () => cv());
    expect(v.assay.status).toBe("done");
    expect(v.assay.titleVariants.map((t) => t.variant)).toEqual(["A", "B"]);
    expect(v.assay.summary?.outcome).toBe("certified");
    expect(v.assay.summary?.readiness).toMatchObject({ khara: 4, total: 4 });
    const db = await getDb();
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
    expect(p.status).toBe("certified");
    expect(p.storeEnabled).toBe(true);
    expect(p.tunedTitle).toBe(v.assay.titleUsed);
    // Persisted results are byte-exact and keep the AI label.
    expect(v.renders.filter((r) => r.status === "success").every((r) => r.hasAiLabel && r.resultUrl?.startsWith("/api/blob/"))).toBe(true);
  }, 90_000);

  it("blocks certification when one body is rendered lighter (fairness gate)", async () => {
    const dark = members[3];
    const { assayId } = await startAssay(productId);
    const v = await drive(assayId, (m) => (m === dark ? cv({ itaOut: 44, dITA: 14 }) : cv()));
    expect(v.assay.summary?.outcome).toBe("not_ready");
    expect(v.assay.summary?.reasons.join(" ")).toMatch(/Fairness gate/);
    const db = await getDb();
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
    expect(p.status).toBe("not_ready");
    expect(p.storeEnabled).toBe(false);
  }, 90_000);

  it("kept every start under Clothsy's 12-per-minute limit", () => {
    const starts = (clothsy() as unknown as { starts: number[] }).starts;
    for (const t of starts) expect(starts.filter((s) => s >= t && s < t + 60_000).length).toBeLessThanOrEqual(11);
  });
});
