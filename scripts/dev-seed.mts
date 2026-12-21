/**
 * DEV ONLY: fills the local PGlite database with placeholder data so every screen can be looked at without
 * spending credits. Products are flat colour swatches and panel "photos" are labelled grey cards: no people.
 * Run with the dev server stopped:  npm run dev:seed
 */
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { getDb, newId, schema } from "../src/lib/db";
import { putBlob } from "../src/lib/storage";
import { startAssay, getAssayView } from "../src/lib/kasauti/assay";
import { pollRender, startQueued } from "../src/lib/render/engine";
import { runCheck } from "../src/lib/kasauti/check";
import type { CheckCv, GarmentCard, PersonBaseline } from "../src/lib/kasauti/types";

if (process.env.VERCEL_ENV || !(process.env.DATABASE_URL ?? "pglite:").startsWith("pglite:")) throw new Error("dev-seed only runs against local PGlite");

const card = (o: Partial<GarmentCard>): GarmentCard => ({
  garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"], primary_colours: [{ name: "maroon", approx_hex: "#7a1f2b" }],
  fabric_guess: "silk", length: "floor", sleeve: "elbow", neckline: "round", closure: "hooks", fit: "flared", key_details: [{ name: "zari border", location: "hem" }], notes: "", ...o,
});
const svg = (bg: string, label: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="52%" font-family="Georgia" font-size="54" fill="#fff" fill-opacity=".85" text-anchor="middle">${label}</text></svg>`);
const img = async (bg: string, label: string) => new Uint8Array(await sharp(svg(bg, label)).jpeg({ quality: 85 }).toBuffer());
const baseline: PersonBaseline = { itaFace: 30, itaBody: 28, shoulderPx: 200, waistRatio: 0.8, hipRatio: 0.95, head: null, box: { x: 0.2, y: 0.05, w: 0.6, h: 0.9 }, w: 900, h: 1200 };
const cv = (o: Partial<CheckCv> = {}): CheckCv => ({ colourDE: 4.2, itaIn: 30, itaOut: 31.4, dITA: 1.4, waistRatio: 0.99, hipRatio: 1.25, ssim: 0.88, resultPalette: null, resultBox: null, cvMs: 380, ...o });

const db = await getDb();
const panel: string[] = [];
for (const [i, [alias, mst, body]] of ([["Panel A", 3, "petite, slim"], ["Panel B", 5, "average height, curvy"], ["Panel C", 7, "tall, broad shoulders"], ["Panel D", 9, "plus size"]] as const).entries()) {
  const p = await putBlob(await img(["#8d8a84", "#77736c", "#615d57", "#4b4843"][i], `${alias} (placeholder)`), "image/jpeg", { isPublic: true });
  const id = newId();
  panel.push(id);
  await db.insert(schema.panelMembers).values({ id, alias, photoUrl: p.url, mst, bodyDescriptor: body, consentRef: `DEV-${i}`, consentSignedAt: "2026-12-01", isReference: i === 0, isJudgeSample: i === 1, baseline });
}
const products = [
  ["Maroon zari lehenga set", "Royal Maroon Bridal Lehenga", "#7a1f2b", card({}), ["wedding", "reception"], 48500, null],
  ["Haldi yellow anarkali", "Sunshine Anarkali Suit", "#d9a520", card({ garment_type: "anarkali", components: ["anarkali", "churidar", "dupatta"], primary_colours: [{ name: "mustard yellow", approx_hex: "#d9a520" }], sleeve: "three_quarter", length: "ankle", closure: "none" }), ["haldi", "mehendi"], 12900, "dupatta"],
  ["Ivory chikankari kurta set", "Lucknowi Ivory Kurta", "#e8e0cc", card({ garment_type: "kurta_set", components: ["kurta", "trousers"], primary_colours: [{ name: "ivory", approx_hex: "#e8e0cc" }], length: "knee", sleeve: "full", closure: "front_buttons", fit: "regular" }), ["mehendi", "sangeet"], 7400, null],
] as const;
for (const [name, brandTitle, hex, c, occ, price, missing] of products) {
  const im = await putBlob(await img(hex, name), "image/jpeg", { isPublic: true });
  const id = newId();
  await db.insert(schema.products).values({
    id, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: missing ? `${name} [mock:${missing}]` : name, brandTitle, imageUrl: im.url, imageW: 900, imageH: 1200,
    card: c, cardConfirmed: true, status: "ready", occasionTags: [...occ], priceInr: price, palette: [{ L: 30, a: 40, b: 15, weight: 1 }],
  });
  const { assayId } = await startAssay(id);
  const done = new Set<string>();
  for (;;) {
    await startQueued();
    const v = (await getAssayView(assayId))!;
    if (v.assay.status === "done" || v.assay.status === "aborted") { console.log(name, "→", v.assay.summary?.outcome); break; }
    for (const r of v.renders) {
      if (r.status === "success" && !done.has(r.id)) { done.add(r.id); await runCheck(r.id, cv(r.panelMemberId === panel[3] && missing ? { dITA: 6.5, itaOut: 36.5 } : {})); }
      else if (r.status === "pending" || r.status === "starting") await pollRender(r.id);
    }
    await new Promise((res) => setTimeout(res, 700));
  }
}
await db.update(schema.products).set({ name: "Haldi yellow anarkali" }).where(eq(schema.products.slug, "haldi-yellow-anarkali"));
console.log("dev seed done");
process.exit(0);
