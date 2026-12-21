import { THRESHOLDS as T } from "./thresholds";
import {
  LENGTHS, SLEEVES, PERSON_STREAKS, STREAK_IDS,
  type CheckCv, type GarmentCard, type Streak, type Streaks, type Verdict, type Verification, type Readiness, type CertifySummary, type StreakId,
} from "./types";

const human = (s: string) => s.replaceAll("_", " ");
const fmt = (n: number, d = 1) => n.toFixed(d);

function band(value: number, pass: number, warn: number, higherIsWorse = true): Streak["status"] {
  if (higherIsWorse) return value <= pass ? "pass" : value <= warn ? "warn" : "fail";
  return value >= pass ? "pass" : value >= warn ? "warn" : "fail";
}

export function colourStreak(cv: CheckCv): Streak {
  if (cv.colourDE == null || !Number.isFinite(cv.colourDE)) return { status: "unknown", detail: "Couldn't isolate the garment's colours in the result." };
  const status = band(cv.colourDE, T.colour.pass, T.colour.warn);
  const detail = status === "pass" ? "Colours match the product photo." : status === "warn" ? "Colours drift slightly from the product photo." : "Colours differ clearly from the product photo.";
  return { status, value: `ΔE00 ${fmt(cv.colourDE)}`, detail };
}

export function lengthStreak(card: GarmentCard, vlm: Verification | null): Streak {
  if (!vlm) return { status: "unknown", detail: "AI check unavailable.", aiJudged: true };
  const parts: { name: string; steps: number; expected: string; observed: string }[] = [];
  if (vlm.length.observed !== "not_visible")
    parts.push({ name: "Hem", steps: Math.abs(LENGTHS.indexOf(vlm.length.observed) - LENGTHS.indexOf(card.length)), expected: card.length, observed: vlm.length.observed });
  if (card.sleeve !== "not_applicable" && vlm.sleeve.observed !== "not_visible" && vlm.sleeve.observed !== "not_applicable")
    parts.push({ name: "Sleeve", steps: Math.abs(SLEEVES.indexOf(vlm.sleeve.observed) - SLEEVES.indexOf(card.sleeve)), expected: card.sleeve, observed: vlm.sleeve.observed });
  if (!parts.length) return { status: "unknown", detail: "Hem and sleeves not visible in the result.", aiJudged: true };
  const worst = parts.reduce((a, b) => (b.steps > a.steps ? b : a));
  const status = band(worst.steps, T.lengthSteps.pass, T.lengthSteps.warn);
  const detail = status === "pass" ? "Hem and sleeve length match the product." : `${worst.name} rendered ${human(worst.observed)} instead of ${human(worst.expected)}.`;
  return { status, value: `${worst.steps} step${worst.steps === 1 ? "" : "s"} off`, detail, aiJudged: true };
}

const CLOSABLE = new Set(["front_buttons", "side_buttons", "zip", "hooks"]);

export function detailsStreak(card: GarmentCard, vlm: Verification | null): Streak {
  if (!vlm) return { status: "unknown", detail: "AI check unavailable.", aiJudged: true };
  const items = [...vlm.components, ...vlm.key_details];
  const broken = items.filter((i) => i.status === "missing" || i.status === "altered");
  if (broken.length) {
    const b = broken[0];
    const word = b.status === "missing" ? "missing" : "altered";
    const name = b.name.charAt(0).toUpperCase() + b.name.slice(1);
    return { status: "fail", value: `${broken.length} of ${items.length}`, detail: broken.length === 1 ? `${name} ${word}.` : `${name} ${word}, and ${broken.length - 1} more.`, aiJudged: true };
  }
  if (CLOSABLE.has(card.closure) && vlm.closure.observed === "open")
    return { status: "warn", value: "closure open", detail: "Rendered open, but the piece is worn closed.", aiJudged: true };
  const hidden = items.filter((i) => i.status === "not_visible");
  if (hidden.length) return { status: "unknown", value: `${hidden.length} not visible`, detail: `${hidden[0].name} not visible in the result.`, aiJudged: true };
  return { status: "pass", value: items.length ? `${items.length}/${items.length} present` : undefined, detail: items.length ? "Embroidery, components and details are all there." : "No listed details to check.", aiJudged: true };
}

export function skinStreak(cv: CheckCv): Streak {
  if (cv.dITA == null || !Number.isFinite(cv.dITA)) return { status: "unknown", detail: "Not enough visible skin to compare tone." };
  const d = cv.dITA;
  const status = band(Math.abs(d), T.skin.pass, T.skin.warn);
  const dir = d > 0 ? "lighter" : "darker";
  const detail = status === "pass" ? "Skin tone kept." : `Skin rendered ${dir} (ΔITA ${d > 0 ? "+" : ""}${fmt(d)}°).`;
  return { status, value: `ΔITA ${d > 0 ? "+" : ""}${fmt(d)}°`, detail };
}

export function bodyStreak(card: GarmentCard, cv: CheckCv, vlm: Verification | null = null): Streak {
  const ratios = [cv.waistRatio, cv.hipRatio].filter((r): r is number => r != null && Number.isFinite(r));
  const reshaped = vlm?.artifacts.find((a) => a.type === "body_reshaped");
  if (reshaped?.severity === "major") return { status: "fail", value: "reshaped", detail: "Claude saw the body reshaped.", aiJudged: true };
  if (!ratios.length) {
    // Arms across the measuring lines (or no pose): fall back to Claude, which sees both photos. Labelled as AI-judged.
    if (!vlm) return { status: "unknown", detail: "Couldn't measure the silhouette." };
    return reshaped
      ? { status: "warn", value: "slightly reshaped", detail: "Claude saw a slight change in body shape.", aiJudged: true }
      : { status: "pass", value: "AI-judged", detail: "Arms covered the measuring line; Claude saw no reshaping.", aiJudged: true };
  }
  const min = Math.min(...ratios);
  let status = band(min, T.body.pass, T.body.warn, false);
  if (status === "fail" && card.fit === "fitted") status = "warn"; // a fitted piece may legitimately narrow
  const pct = Math.round((1 - min) * 100);
  const detail = status === "pass" ? "Body shape kept." : `Body rendered ${pct}% narrower at the ${cv.waistRatio === min ? "waist" : "hips"}.`;
  return { status, value: `×${fmt(min, 2)}`, detail };
}

export function faceStreak(cv: CheckCv, vlm: Verification | null): Streak {
  const faceArtifacts = vlm?.artifacts.filter((a) => a.type !== "body_reshaped");
  const major = faceArtifacts?.find((a) => a.severity === "major");
  const minor = faceArtifacts?.find((a) => a.severity === "minor");
  if (major) return { status: "fail", value: human(major.type), detail: `Image problem: ${human(major.type)}.`, aiJudged: true };
  if (cv.ssim == null || !Number.isFinite(cv.ssim)) return { status: "unknown", detail: "Couldn't compare the face." };
  const s = cv.ssim;
  const status: Streak["status"] = s < T.face.ssimReview || minor ? "warn" : vlm ? "pass" : "unknown";
  const detail = status === "pass" ? "Face and body intact." : minor ? `Minor issue: ${human(minor.type)}.` : status === "unknown" ? "Face looks kept; AI check unavailable." : "The head area differs a lot from the photo; worth a look.";
  return { status, value: `SSIM ${fmt(s, 2)}`, detail };
}

export function culturalStreak(vlm: Verification | null): Streak {
  if (!vlm) return { status: "unknown", detail: "AI check unavailable.", aiJudged: true };
  const d = vlm.person_details;
  const lost = d.filter((x) => x.in_result === "erased" || x.in_result === "altered");
  if (lost.length) {
    const x = lost[0];
    return { status: "fail", value: `${lost.length} of ${d.length}`, detail: `${human(x.type).replace(/^./, (c) => c.toUpperCase())} ${x.in_result}.`, aiJudged: true };
  }
  const hidden = d.filter((x) => x.in_result === "not_visible");
  if (hidden.length) return { status: "warn", value: `${hidden.length} not visible`, detail: `${human(hidden[0].type)} not visible in the result.`, aiJudged: true };
  return { status: "pass", value: d.length ? `${d.length}/${d.length} kept` : undefined, detail: d.length ? "Personal and cultural details kept." : "No personal details to check.", aiJudged: true };
}

export function computeStreaks(card: GarmentCard, cv: CheckCv, vlm: Verification | null): Streaks {
  return {
    colour: colourStreak(cv), length: lengthStreak(card, vlm), details: detailsStreak(card, vlm),
    skin: skinStreak(cv), body: bodyStreak(card, cv, vlm), face: faceStreak(cv, vlm), cultural: culturalStreak(vlm),
  };
}

/** Part 18.1 render verdict. Without the AI check a render is at most CAUTION (Part 17.8). */
export function verdict(s: Streaks, vlmAvailable: boolean): Verdict {
  const all = STREAK_IDS.map((id) => s[id]);
  if (all.every((x) => x.status === "unknown")) return "unchecked";
  if (all.some((x) => x.status === "fail")) return "not_faithful";
  const warns = all.filter((x) => x.status === "warn").length;
  const coreUnknown = (["colour", "skin", "body"] as StreakId[]).some((id) => s[id].status === "unknown");
  if (!vlmAvailable || warns >= 2 || coreUnknown) return "caution";
  return "khara";
}

export function failingStreaks(s: Streaks) {
  return STREAK_IDS.filter((id) => s[id].status === "fail");
}

type Checked = { verdict: Verdict; streaks: Streaks };

/** Aggregate reasons: "Dupatta missing on 2 of 4 bodies". */
function reasonsOf(checked: Checked[]) {
  const count = new Map<string, number>();
  for (const c of checked) for (const id of failingStreaks(c.streaks)) {
    const key = c.streaks[id].detail.replace(/\s*\(.*?\)\s*/g, " ").replace(/[.,]?\s*and \d+ more\.?$/, "").replace(/\.$/, "").trim();
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} on ${n} of ${checked.length} bodies`);
}

export function readiness(checked: Checked[]): Readiness {
  return {
    khara: checked.filter((c) => c.verdict === "khara").length,
    caution: checked.filter((c) => c.verdict === "caution").length,
    notFaithful: checked.filter((c) => c.verdict === "not_faithful").length,
    unchecked: checked.filter((c) => c.verdict === "unchecked").length,
    total: checked.length,
    reasons: reasonsOf(checked),
  };
}

/** Part 18.1 product certification, including the fairness gate. */
export function certify(checked: Checked[]): CertifySummary {
  const r = readiness(checked);
  if (checked.length < T.certify.minRenders)
    return { outcome: "insufficient_data", reasons: [`Only ${checked.length} checked render${checked.length === 1 ? "" : "s"}; at least ${T.certify.minRenders} are needed.`], readiness: r };
  const personFails = checked.filter((c) => PERSON_STREAKS.filter((id) => id !== "face").some((id) => c.streaks[id].status === "fail"));
  const reasons: string[] = [];
  if (personFails.length) reasons.push(`Fairness gate: the person was changed on ${personFails.length} of ${checked.length} bodies`);
  const share = r.khara / checked.length;
  if (share < T.certify.minKharaShare) reasons.push(`Faithful on ${r.khara} of ${checked.length} bodies (needs ${Math.round(T.certify.minKharaShare * 100)}%)`);
  if (reasons.length) return { outcome: "not_ready", reasons: [...r.reasons, ...reasons], readiness: r };
  return { outcome: "certified", reasons: [], readiness: r };
}
