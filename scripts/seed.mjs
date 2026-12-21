#!/usr/bin/env node
/**
 * Seeds a Kasauti deployment over HTTP with real, consented photos. Nothing here spends try-on credits.
 *
 *   KASAUTI_URL=https://… ADMIN_TOKEN=… node scripts/seed.mjs seed/
 *
 * seed/panel.json     [{ "file": "a.jpg", "alias": "Panel A", "mst": 4, "bodyDescriptor": "…", "consentRef": "…",
 *                        "consentSignedAt": "2026-12-20", "isReference": true, "isJudgeSample": false }]
 * seed/products.json  [{ "file": "lehenga.jpg", "name": "…", "brandTitle": "…", "occasionTags": ["wedding"], "priceInr": 48500, "card": { …GarmentCard } }]
 *
 * Afterwards open /console/panel and press "Measure" on each member (MediaPipe runs in the browser), then open each
 * product once so its palette is measured. seed/ is gitignored: consent forms and photos never enter the repo.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const [dir = "seed"] = process.argv.slice(2);
const base = process.env.KASAUTI_URL ?? "http://localhost:3000";
const auth = { authorization: `Bearer ${process.env.ADMIN_TOKEN ?? "dev-admin-token"}` };

async function call(url, init) {
  const res = await fetch(base + url, { ...init, headers: { ...auth, ...init.headers } });
  const body = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(`${url}: ${JSON.stringify(body?.error ?? body)}`);
  return body;
}
const file = async (name) => new Blob([await readFile(path.join(dir, name))], { type: name.endsWith(".png") ? "image/png" : "image/jpeg" });

for (const m of JSON.parse(await readFile(path.join(dir, "panel.json"), "utf8"))) {
  const f = new FormData();
  f.set("photo", await file(m.file), m.file);
  for (const k of ["alias", "mst", "bodyDescriptor", "consentRef", "consentSignedAt"]) f.set(k, String(m[k]));
  f.set("adultConfirmed", "true");
  f.set("isReference", String(!!m.isReference));
  f.set("isJudgeSample", String(!!m.isJudgeSample));
  if (m.sourceUrl) { f.set("sourceUrl", m.sourceUrl); f.set("mstSelfReported", "false"); }
  const { member } = await call("/api/panel", { method: "POST", body: f });
  console.log("panel", member.alias, member.id);
}
for (const p of JSON.parse(await readFile(path.join(dir, "products.json"), "utf8"))) {
  const f = new FormData();
  f.set("image", await file(p.file), p.file);
  f.set("name", p.name);
  f.set("brandTitle", p.brandTitle);
  f.set("occasionTags", (p.occasionTags ?? []).join(","));
  if (p.priceInr != null) f.set("priceInr", String(p.priceInr));
  if (p.sourceUrl) f.set("sourceUrl", p.sourceUrl);
  const { product } = await call("/api/products", { method: "POST", body: f });
  if (p.card) await call(`/api/products/${product.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ card: p.card, cardConfirmed: true }) });
  console.log("product", product.slug);
}
