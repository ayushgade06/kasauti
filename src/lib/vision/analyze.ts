"use client";
import { srgbToLab, deltaE76, type Lab } from "./color";
import { litIta, medianLab } from "./ita";
import { kmeansLab, paletteDistance, type Cluster } from "./kmeans";
import { ssim, toGray } from "./ssim";
import { laplacianVariance, rowRun } from "./geometry";
import { evaluateGates, type GateResult, type Landmark } from "./gates";
import { loadVision } from "./mediapipe";
import type { Box, CheckCv, GarmentCard, PersonBaseline } from "@/lib/kasauti/types";

const WORK_EDGE = 1024; // analysis resolution
const HEAD = 64;

export type Raster = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number; data: Uint8ClampedArray; naturalLongEdge: number };

/** Decode with EXIF orientation applied, and draw at ≤ maxEdge. */
export async function rasterize(src: Blob | string, maxEdge = WORK_EDGE): Promise<Raster> {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const naturalLongEdge = Math.max(bmp.width, bmp.height);
  bmp.close();
  return { canvas, ctx, w, h, data: ctx.getImageData(0, 0, w, h).data, naturalLongEdge };
}

/** Client-side resize to ≤ 1600 px JPEG q0.88: strips EXIF/GPS, converts HEIC/WebP when the browser can decode them. */
export async function prepareUpload(file: Blob, maxEdge = 1600): Promise<{ blob: Blob; w: number; h: number; naturalLongEdge: number }> {
  const r = await rasterize(file, maxEdge);
  const blob = await new Promise<Blob>((res, rej) => r.canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.88));
  return { blob, w: r.w, h: r.h, naturalLongEdge: r.naturalLongEdge };
}

const labAt = (d: Uint8ClampedArray, i: number) => srgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);

/** Sample Lab values of pixels where pred(x, y) holds, at most ~max samples. */
function sample(r: Raster, pred: (x: number, y: number) => boolean, max = 20000): Lab[] {
  const out: Lab[] = [];
  let count = 0;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (pred(x, y)) count++;
  const stride = Math.max(1, Math.floor(count / max));
  let k = 0;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    if (!pred(x, y)) continue;
    if (k++ % stride === 0) out.push(labAt(r.data, y * r.w + x));
  }
  return out;
}

/** Count connected components (4-neighbour) of `cls` in a category mask, ignoring specks. */
function components(mask: Uint8Array, w: number, h: number, cls: number, minArea: number) {
  const seen = new Uint8Array(w * h);
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || mask[i] !== cls) continue;
    let area = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      area++;
      const x = j % w, y = (j / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (!seen[q] && mask[q] === cls) { seen[q] = 1; stack.push(q); }
      }
    }
    if (area >= minArea) n++;
  }
  return n;
}

export type PersonAnalysis = {
  baseline: PersonBaseline;
  gates: GateResult[];
  landmarks: Landmark[] | null;
  poseCount: number;
  /** pixels per class, mask at raster size: 0 bg, 1 hair, 2 body-skin, 3 face-skin, 4 clothes, 5 others */
  classes: Uint8Array;
  raster: Raster;
  ms: number;
};

export async function analyzePerson(src: Blob | string): Promise<PersonAnalysis> {
  const { pose, seg } = await loadVision();
  const r = await rasterize(src);
  const t0 = performance.now();
  const poseRes = pose.detect(r.canvas);
  const segRes = seg.segment(r.canvas);
  const cm = segRes.categoryMask!;
  const mw = cm.width, mh = cm.height;
  const raw = cm.getAsUint8Array();
  // Resample the category mask to raster size (nearest).
  const classes = new Uint8Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++)
    classes[y * r.w + x] = raw[Math.min(mh - 1, Math.floor((y * mh) / r.h)) * mw + Math.min(mw - 1, Math.floor((x * mw) / r.w))];
  segRes.close();
  const faceComponents = components(raw, mw, mh, 3, Math.max(20, mw * mh * 0.002));

  const lm = poseRes.landmarks[0] ?? null;
  const landmarks: Landmark[] | null = lm ? lm.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility })) : null;
  const person = (x: number, y: number) => classes[y * r.w + x] !== 0;

  // Person bounding box (normalised).
  let x0 = r.w, y0 = r.h, x1 = 0, y1 = 0;
  for (let y = 0; y < r.h; y += 2) for (let x = 0; x < r.w; x += 2) if (person(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const box: Box = x1 > x0 ? { x: x0 / r.w, y: y0 / r.h, w: (x1 - x0) / r.w, h: (y1 - y0) / r.h } : { x: 0, y: 0, w: 1, h: 1 };

  const face = sample(r, (x, y) => classes[y * r.w + x] === 3, 6000);
  const body = sample(r, (x, y) => classes[y * r.w + x] === 2, 6000);
  const itaFace = face.length > 50 ? litIta(face) : null;
  const itaBody = body.length > 50 ? litIta(body) : null;

  // Geometry from pose landmarks (pixels).
  let shoulderPx = 0, waistRatio: number | null = null, hipRatio: number | null = null;
  let head: number[] | null = null;
  let sharp = 0;
  if (lm) {
    const P = (i: number) => ({ x: lm[i].x * r.w, y: lm[i].y * r.h });
    const [ls, rs, lh, rh] = [P(11), P(12), P(23), P(24)];
    shoulderPx = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    const sy = (ls.y + rs.y) / 2, hy = (lh.y + rh.y) / 2, cx = (ls.x + rs.x + lh.x + rh.x) / 4;
    const mask = new Uint8Array(r.w * r.h);
    for (let i = 0; i < mask.length; i++) mask[i] = classes[i] !== 0 ? 1 : 0;
    // Arms at a row (hands on hips, arms crossed or behind the back) widen it: skip that row rather than mismeasure.
    const torso = Math.abs(hy - sy);
    const width = (row: number) => {
      const e = rowRun(mask, r.w, r.h, row, cx);
      if (!e) return 0;
      const armInRun = [13, 14, 15, 16].some((k) => lm[k] && Math.abs(lm[k].y * r.h - row) < 0.15 * torso && lm[k].x * r.w >= e[0] - 3 && lm[k].x * r.w <= e[1] + 3);
      return armInRun ? 0 : e[1] - e[0] + 1;
    };
    const waistW = width(sy + 0.6 * (hy - sy)), hipW = width(hy);
    if (shoulderPx > 10) {
      waistRatio = waistW > 0 ? waistW / shoulderPx : null;
      hipRatio = hipW > 0 ? hipW / shoulderPx : null;
    }
    // Head crop: bbox of face landmarks 0–10 × 1.6, square, 64×64 grayscale.
    const fx = lm.slice(0, 11).map((p) => p.x * r.w), fy = lm.slice(0, 11).map((p) => p.y * r.h);
    const cxh = (Math.min(...fx) + Math.max(...fx)) / 2, cyh = (Math.min(...fy) + Math.max(...fy)) / 2;
    const side = Math.max(Math.max(...fx) - Math.min(...fx), Math.max(...fy) - Math.min(...fy), 8) * 1.6;
    const c = document.createElement("canvas");
    c.width = HEAD; c.height = HEAD;
    const hctx = c.getContext("2d", { willReadFrequently: true })!;
    hctx.drawImage(r.canvas, cxh - side / 2, cyh - side / 2, side, side, 0, 0, HEAD, HEAD);
    head = Array.from(toGray(hctx.getImageData(0, 0, HEAD, HEAD).data, HEAD, HEAD), (v) => Math.round(v));
    // Sharpness on the face/torso crop.
    const ty0 = Math.max(0, Math.round(cyh - side)), ty1 = Math.min(r.h, Math.round(hy));
    const tx0 = Math.max(0, Math.round(Math.min(ls.x, rs.x))), tx1 = Math.min(r.w, Math.round(Math.max(ls.x, rs.x)));
    if (tx1 - tx0 > 16 && ty1 - ty0 > 16) {
      const crop = r.ctx.getImageData(tx0, ty0, tx1 - tx0, ty1 - ty0);
      sharp = laplacianVariance(toGray(crop.data, crop.width, crop.height), crop.width, crop.height);
    }
  }

  // Exposure over person pixels.
  let sumL = 0, nL = 0, clipped = 0;
  for (let i = 0; i < r.w * r.h; i += 7) {
    if (classes[i] === 0) continue;
    const [R, G, B] = [r.data[i * 4], r.data[i * 4 + 1], r.data[i * 4 + 2]];
    if (Math.max(R, G, B) >= 254 || Math.min(R, G, B) <= 1) clipped++;
    sumL += srgbToLab(R, G, B).L;
    nL++;
  }

  const gates = evaluateGates({
    poseCount: poseRes.landmarks.length, faceComponents, landmarks, personBBoxHeightFrac: box.h,
    sharpness: sharp, meanL: nL ? sumL / nL : 0, clippedFrac: nL ? clipped / nL : 1, longEdge: r.naturalLongEdge,
  });
  return {
    baseline: { itaFace, itaBody, shoulderPx, waistRatio, hipRatio, head, box, w: r.w, h: r.h },
    gates, landmarks, poseCount: poseRes.landmarks.length, classes, raster: r, ms: performance.now() - t0,
  };
}

/** Product palette: k-means (k = 3) over garment pixels, i.e. pixels far (ΔE76 > 15) from the border-estimated background. */
export async function analyzeProduct(src: Blob | string): Promise<Cluster[]> {
  // On-model product photo: the garment is the clothes segment (the border is busy scenery, not a backdrop).
  const p = await analyzePerson(src);
  if (p.poseCount >= 1) {
    const clothes = sample(p.raster, (x, y) => p.classes[y * p.raster.w + x] === 4, 20000);
    if (clothes.length > 300) return kmeansLab(clothes, 3);
  }
  const r = await rasterize(src, 768);
  const ring = Math.max(2, Math.round(Math.min(r.w, r.h) * 0.04));
  const border = sample(r, (x, y) => x < ring || y < ring || x >= r.w - ring || y >= r.h - ring, 4000);
  const bg = medianLab(border);
  const garment = sample(r, (x, y) => deltaE76(labAt(r.data, y * r.w + x), bg) > 15, 20000);
  return kmeansLab(garment.length > 200 ? garment : sample(r, () => true), 3);
}

/** Expected hem row from the card (Part 18.1 streak 1 body zone). */
function zone(card: GarmentCard, lm: Landmark[], h: number) {
  const y = (i: number) => lm[i].y * h;
  const shoulder = (y(11) + y(12)) / 2, hip = (y(23) + y(24)) / 2, knee = (y(25) + y(26)) / 2, ankle = (y(27) + y(28)) / 2;
  const hem: Record<GarmentCard["length"], number> = {
    cropped: shoulder + (hip - shoulder) * 0.7, hip, mid_thigh: (hip + knee) / 2, knee, mid_calf: (knee + ankle) / 2, ankle, floor: h,
  };
  return card.api_category === "bottom" ? { top: hip, bottom: Math.max(ankle, hem[card.length]) } : { top: shoulder, bottom: hem[card.length] };
}

/** CV metrics for streaks 1, 4, 5, 6: result vs the person's baseline and the product palette. */
export async function compareResult(resultSrc: string, baseline: PersonBaseline, productPalette: Cluster[], card: GarmentCard): Promise<CheckCv> {
  const t0 = performance.now();
  const a = await analyzePerson(resultSrc);
  const r = a.raster;
  let resultPalette: Cluster[] | null = null;
  let colourDE: number | null = null;
  let note: string | undefined;
  if (a.landmarks) {
    const z = zone(card, a.landmarks, r.h);
    const clothes = sample(r, (x, y) => y >= z.top && y <= z.bottom && a.classes[y * r.w + x] === 4, 20000);
    if (clothes.length > 300) {
      resultPalette = kmeansLab(clothes, 3);
      colourDE = paletteDistance(productPalette, resultPalette, 2);
    } else note = "Too few garment pixels in the expected zone.";
  } else note = "No pose found in the result.";

  // Compare like with like: face skin if both have it, else body skin.
  const itaIn = baseline.itaFace != null && a.baseline.itaFace != null ? baseline.itaFace : baseline.itaBody;
  const itaOut = baseline.itaFace != null && a.baseline.itaFace != null ? a.baseline.itaFace : a.baseline.itaBody;
  const dITA = itaIn != null && itaOut != null ? itaOut - itaIn : null;
  const ratio = (out: number | null, inp: number | null) => (out != null && inp != null && inp > 0 ? out / inp : null);
  const s = a.baseline.head && baseline.head ? ssim(Float32Array.from(baseline.head), Float32Array.from(a.baseline.head), HEAD, HEAD) : null;
  return {
    colourDE: colourDE != null && Number.isFinite(colourDE) ? colourDE : null,
    itaIn, itaOut, dITA,
    waistRatio: ratio(a.baseline.waistRatio, baseline.waistRatio),
    hipRatio: ratio(a.baseline.hipRatio, baseline.hipRatio),
    ssim: s, resultPalette, resultBox: a.baseline.box, cvMs: performance.now() - t0, note,
  };
}
