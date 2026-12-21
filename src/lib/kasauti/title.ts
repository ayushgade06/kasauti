import type { GarmentCard, Streaks, Verdict } from "./types";

/** Clothsy's `title` is the only control the API exposes (≤ 120 chars). Pure, deterministic. */
export const MAX_TITLE = 120;

const TYPE_LABEL: Partial<Record<GarmentCard["garment_type"], string>> = {
  kurta_set: "kurta set", lehenga_set: "lehenga set", nehru_jacket: "Nehru jacket", t_shirt: "T-shirt",
};
const typeLabel = (c: GarmentCard) => TYPE_LABEL[c.garment_type] ?? c.garment_type.replaceAll("_", " ");
const lengthLabel = (l: GarmentCard["length"]) => `${l.replaceAll("_", "-")}-length`;
const sleeveLabel = (s: GarmentCard["sleeve"]) =>
  s === "not_applicable" ? null : s === "sleeveless" ? "sleeveless" : `${s.replaceAll("_", "-")} sleeves`;
const closureLabel = (c: GarmentCard["closure"]) =>
  ({ front_buttons: "buttoned front", side_buttons: "side buttons", zip: "zip closure", hooks: "hook closure", tie: "tie fastening", wrap: "wrap style" } as Record<string, string>)[c] ?? null;

/** Join clauses in order, dropping trailing ones that don't fit. The head clause is always kept (and hard-truncated). */
export function fitClauses(clauses: (string | null | undefined)[], max = MAX_TITLE) {
  const parts = clauses.filter((c): c is string => !!c && c.trim().length > 0).map((c) => c.trim());
  if (!parts.length) return "";
  let out = parts[0].slice(0, max);
  for (const p of parts.slice(1)) {
    if (out.length + 2 + p.length > max) break;
    out += `, ${p}`;
  }
  return out;
}

const type = (c: GarmentCard) => typeLabel(c).toLowerCase();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const IMPLIED = new Set(["blouse", "choli"]); // part of a lehenga set; naming them adds noise

/** Components worth naming after the type: "lehenga set" + [lehenga, blouse, dupatta] → ["dupatta"]. */
const extraComponents = (c: GarmentCard) =>
  c.components.map((x) => x.toLowerCase()).filter((x) => !type(c).includes(x) && !IMPLIED.has(x));

function head(c: GarmentCard) {
  const comps = extraComponents(c);
  return [c.primary_colours[0]?.name, c.fabric_guess, typeLabel(c)].filter(Boolean).join(" ") + (comps.length ? ` with ${comps.join(" and ")}` : "");
}

/** Variant B: "{colour} {fabric} {type} with {components}, {length}, {sleeves}, {closure}, {key detail}". */
export function composeTitle(c: GarmentCard) {
  const d = c.key_details[0];
  return fitClauses([capital(head(c)), lengthLabel(c.length), sleeveLabel(c.sleeve), closureLabel(c.closure), d ? [d.name, d.location && `on ${d.location}`].filter(Boolean).join(" ") : null]);
}

export type RepairNeeds = { lengthFail: boolean; missingComponents: string[]; closureOpen: boolean };

/** Derive what a repair title must emphasise from a render's streaks + the VLM components. */
export function repairNeeds(s: Streaks, missing: string[]): RepairNeeds | null {
  const needs = {
    lengthFail: s.length.status === "fail",
    missingComponents: s.details.status === "fail" ? missing : [],
    closureOpen: s.details.status === "warn" && /open/.test(s.details.detail),
  };
  return needs.lengthFail || needs.missingComponents.length || needs.closureOpen ? needs : null;
}

/** Variant C (Part 18.2 F7 repair rules). */
export function composeRepairTitle(c: GarmentCard, n: RepairNeeds) {
  const missing = n.missingComponents.map((m) => m.toLowerCase());
  const comps = [...new Set([...extraComponents(c), ...missing])].filter((x) => !type(c).includes(x));
  const colour = c.primary_colours[0]?.name;
  let h = [colour, c.fabric_guess, typeLabel(c)].filter(Boolean).join(" ") + (comps.length ? ` with ${comps.join(" and ")}` : "");
  if (n.lengthFail) h = `${capital(lengthLabel(c.length))} ${h.charAt(0).toLowerCase()}${h.slice(1)}`;
  const dupattaHint = missing.includes("dupatta") ? "dupatta draped over left shoulder" : null;
  const d = c.key_details[0];
  return fitClauses([
    capital(h),
    dupattaHint,
    n.closureOpen ? "worn buttoned closed" : null,
    n.lengthFail ? null : lengthLabel(c.length),
    sleeveLabel(c.sleeve),
    d ? d.name : null,
  ]);
}

type Candidate = { variant: string; verdict: Verdict; streaks: Streaks; colourDE: number | null };

/** Winner rule: fewest fails, then fewest warns, then lowest colour ΔE; ties keep the earlier variant. */
export function pickWinner<T extends Candidate>(cands: T[]): T | null {
  const score = (c: T) => {
    const st = Object.values(c.streaks).map((x) => x.status);
    return [st.filter((s) => s === "fail").length, st.filter((s) => s === "warn").length, c.colourDE ?? 99];
  };
  let best: T | null = null;
  for (const c of cands) {
    if (!best) { best = c; continue; }
    const [a, b] = [score(c), score(best)];
    const cmp = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    if (cmp < 0) best = c;
  }
  return best;
}
