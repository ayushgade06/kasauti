import { STREAK_IDS, type StreakId, type Streaks, type Verdict, type CheckCv, type TitleVariant, type CertifySummary } from "./types";

/** Pure aggregates for the Fairness & Fidelity Report. Every number carries its n. */
export type ReportInput = {
  products: { id: string; name: string; garmentType: string | null; status: string }[];
  panel: { id: string; alias: string; mst: number; bodyDescriptor: string }[];
  assays: { id: string; productId: string; status: string; titleVariants: TitleVariant[]; titleUsed: string | null; summary: CertifySummary | null }[];
  renders: { id: string; kind: string; productId: string; assayId: string | null; panelMemberId: string | null; status: string; createdAt: Date; startedAt: Date | null; completedAt: Date | null; resultUrl: string | null; titleUsed: string }[];
  checks: { renderId: string; verdict: Verdict; streaks: Streaks; cv: CheckCv; createdAt: Date; vlmMs: number | null }[];
  labels: { renderId: string; label: "faithful" | "minor" | "unfaithful" }[];
  spentUsd: number;
};

export function quantile(xs: number[], q: number) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo); // same as percentile_cont
}
const stat = (xs: number[]) => ({ n: xs.length, p50: quantile(xs, 0.5), p95: quantile(xs, 0.95) });

export function buildReport(d: ReportInput) {
  const assayRenderIds = new Set(d.renders.filter((r) => r.assayId && r.panelMemberId).map((r) => r.id));
  const checks = d.checks.filter((c) => assayRenderIds.has(c.renderId));
  const renderOf = new Map(d.renders.map((r) => [r.id, r]));
  const doneAssays = d.assays.filter((a) => a.status === "done" || a.status === "aborted");
  const assayedProducts = new Set(doneAssays.map((a) => a.productId));
  const success = d.renders.filter((r) => r.status === "success" && r.assayId);
  const renderMs = success.filter((r) => r.startedAt && r.completedAt).map((r) => (r.completedAt!.getTime() - r.startedAt!.getTime()) / 1000);

  const byStreak = Object.fromEntries(STREAK_IDS.map((id) => {
    const counts = { pass: 0, warn: 0, fail: 0, unknown: 0 };
    for (const c of checks) counts[c.streaks[id].status]++;
    return [id, { ...counts, n: checks.length }];
  })) as Record<StreakId, { pass: number; warn: number; fail: number; unknown: number; n: number }>;

  const people = d.panel.map((m) => {
    const mine = checks.filter((c) => renderOf.get(c.renderId)?.panelMemberId === m.id);
    const ditas = mine.map((c) => c.cv.dITA).filter((x): x is number => x != null && Number.isFinite(x));
    return {
      id: m.id, alias: m.alias, mst: m.mst, bodyDescriptor: m.bodyDescriptor, n: mine.length,
      dITA: ditas, meanDITA: ditas.length ? ditas.reduce((a, b) => a + b, 0) / ditas.length : null,
      lighterFails: mine.filter((c) => c.streaks.skin.status === "fail" && (c.cv.dITA ?? 0) > 0).length,
      slimming: mine.filter((c) => c.streaks.body.status !== "pass" && c.streaks.body.status !== "unknown").length,
      erasures: mine.filter((c) => c.streaks.cultural.status === "fail").length,
      khara: mine.filter((c) => c.verdict === "khara").length,
    };
  });

  const typeRows = new Map<string, { type: string; assayed: number; certified: number }>();
  for (const p of d.products.filter((p) => assayedProducts.has(p.id))) {
    const t = p.garmentType ?? "other";
    const row = typeRows.get(t) ?? { type: t, assayed: 0, certified: 0 };
    row.assayed++;
    if (p.status === "certified") row.certified++;
    typeRows.set(t, row);
  }

  // Title tuning: which variant won, and how each variant scored on the reference body.
  const variantStats: Record<string, { n: number; wins: number; fails: number; de: number[] }> = {};
  for (const a of doneAssays) {
    for (const v of a.titleVariants) {
      const c = d.checks.find((x) => x.renderId === v.renderId);
      const s = (variantStats[v.variant] ??= { n: 0, wins: 0, fails: 0, de: [] });
      if (!c) continue;
      s.n++;
      s.fails += STREAK_IDS.filter((id) => c.streaks[id].status === "fail").length;
      if (c.cv.colourDE != null) s.de.push(c.cv.colourDE);
      if (a.titleVariants.length > 1 && v.title === a.titleUsed) s.wins++;
    }
  }
  const tuning = Object.entries(variantStats).sort(([a], [b]) => a.localeCompare(b)).map(([variant, s]) => ({
    variant, n: s.n, wins: s.wins, failsPerRender: s.n ? s.fails / s.n : null, meanDE: s.de.length ? s.de.reduce((a, b) => a + b, 0) / s.de.length : null,
  }));
  const tunedAssays = doneAssays.filter((a) => a.titleVariants.length > 1).length;

  const latency = ["tune", "repair", "assay", "shopper"].map((kind) => {
    const rs = d.renders.filter((r) => r.kind === kind);
    const checkMs = rs.flatMap((r) => {
      const c = d.checks.find((x) => x.renderId === r.id);
      return c && r.completedAt ? [(c.createdAt.getTime() - r.completedAt.getTime()) / 1000] : [];
    });
    return {
      kind,
      queue: stat(rs.filter((r) => r.startedAt).map((r) => (r.startedAt!.getTime() - r.createdAt.getTime()) / 1000)),
      render: stat(rs.filter((r) => r.startedAt && r.completedAt && r.status === "success").map((r) => (r.completedAt!.getTime() - r.startedAt!.getTime()) / 1000)),
      verdict: stat(checkMs),
    };
  }).filter((l) => l.render.n > 0);

  // Calibration: human labels vs verdicts.
  const map: Record<string, Verdict> = { faithful: "khara", minor: "caution", unfaithful: "not_faithful" };
  const labelled = d.labels.flatMap((l) => {
    const c = d.checks.find((x) => x.renderId === l.renderId);
    return c ? [{ label: l.label, verdict: c.verdict }] : [];
  });
  const calibration = {
    n: labelled.length,
    agreement: labelled.length ? labelled.filter((x) => map[x.label] === x.verdict).length / labelled.length : null,
    falseKhara: labelled.filter((x) => x.label === "unfaithful" && x.verdict === "khara").length,
    unfaithfulN: labelled.filter((x) => x.label === "unfaithful").length,
    falseAlarm: labelled.filter((x) => x.label === "faithful" && x.verdict === "not_faithful").length,
    faithfulN: labelled.filter((x) => x.label === "faithful").length,
  };

  const productName = new Map(d.products.map((p) => [p.id, p.name]));
  const alias = new Map(d.panel.map((m) => [m.id, m.alias]));
  const gallery = checks.filter((c) => c.verdict === "not_faithful").map((c) => {
    const r = renderOf.get(c.renderId)!;
    const failing = STREAK_IDS.filter((id) => c.streaks[id].status === "fail");
    return { renderId: r.id, resultUrl: r.resultUrl, product: productName.get(r.productId) ?? "", alias: alias.get(r.panelMemberId ?? "") ?? "", reasons: failing.map((id) => c.streaks[id].detail) };
  }).slice(0, 12);

  return {
    headline: {
      productsAssayed: assayedProducts.size,
      renders: success.length,
      checked: checks.length,
      p50: quantile(renderMs, 0.5), p95: quantile(renderMs, 0.95), latencyN: renderMs.length,
      certified: d.products.filter((p) => p.status === "certified").length,
      notReady: d.products.filter((p) => p.status === "not_ready" || p.status === "unsupported").length,
      lighterFails: people.reduce((a, p) => a + p.lighterFails, 0),
      erasures: people.reduce((a, p) => a + p.erasures, 0),
      khara: checks.filter((c) => c.verdict === "khara").length,
      panelSize: d.panel.length,
    },
    byStreak, people, byType: [...typeRows.values()], tuning, tunedAssays, latency, calibration, gallery, spentUsd: d.spentUsd,
  };
}
export type Report = ReturnType<typeof buildReport>;
