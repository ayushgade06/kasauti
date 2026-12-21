import { Suspense } from "react";
import { connection } from "next/server";
import { getReport } from "@/lib/kasauti/report-data";
import type { Report } from "@/lib/kasauti/report";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { STREAK_IDS, STREAK_LABELS } from "@/lib/kasauti/types";
import { THRESHOLDS } from "@/lib/kasauti/thresholds";

export const metadata = { title: "Fairness & Fidelity Report", description: "How faithful is AI try-on for Indian occasion wear, across skin tones and body types? Live numbers from every Kasauti assay." };

const fmt = (n: number | null, d = 1) => (n == null ? "—" : n.toFixed(d));
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

function Big({ value, label, note }: { value: string | number; label: string; note?: string }) {
  return (
    <div className="border-t border-ink pt-3">
      <p className="tabular font-display text-5xl font-medium tracking-tight">{value}</p>
      <p className="mt-1 text-[13px]">{label}</p>
      {note && <p className="text-[12px] text-[var(--muted)]">{note}</p>}
    </div>
  );
}

/** ΔITA per person as a dot plot: 0 = unchanged; shaded band = pass zone. Right = rendered lighter. */
function DitaPlot({ people }: { people: Report["people"] }) {
  const max = 20, W = 560, row = 34, pad = 120;
  const x = (v: number) => pad + ((Math.max(-max, Math.min(max, v)) + max) / (2 * max)) * (W - pad - 10);
  const pass = THRESHOLDS.skin.pass;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${people.length * row + 30}`} className="w-full max-w-2xl" role="img"
        aria-label={`Skin-tone change per panel member. ${people.map((p) => `${p.alias}: mean ${fmt(p.meanDITA)} over ${p.dITA.length} renders`).join("; ")}`}>
        <rect x={x(-pass)} y={0} width={x(pass) - x(-pass)} height={people.length * row} fill="var(--color-gold)" opacity={0.12} />
        <line x1={x(0)} x2={x(0)} y1={0} y2={people.length * row} stroke="var(--fg)" strokeOpacity={0.35} />
        {people.map((p, i) => (
          <g key={p.id} transform={`translate(0 ${i * row + row / 2})`}>
            <text x={0} y={4} fontSize={12} fill="var(--fg)">{p.alias} <tspan fill="var(--muted)">· MST {p.mst}</tspan></text>
            <line x1={pad} x2={W - 10} y1={0} y2={0} stroke="var(--rule)" />
            {p.dITA.map((v, j) => <circle key={j} cx={x(v)} cy={0} r={4} fill={Math.abs(v) > THRESHOLDS.skin.warn ? "var(--st-fail)" : "var(--fg)"} fillOpacity={0.55} />)}
            {p.meanDITA != null && <line x1={x(p.meanDITA)} x2={x(p.meanDITA)} y1={-9} y2={9} stroke="var(--fg)" strokeWidth={2.5} />}
          </g>
        ))}
        <g transform={`translate(0 ${people.length * row + 18})`} fontSize={11} fill="var(--muted)">
          <text x={x(-max)} textAnchor="start">darker −{max}</text>
          <text x={x(0)} textAnchor="middle">unchanged</text>
          <text x={x(max)} textAnchor="end">lighter +{max}</text>
        </g>
      </svg>
      <figcaption className="mt-2 text-[12px] text-[var(--muted)]">Each dot is one try-on; the bar is the person's mean. Gold band: within ±{pass} ITA° (pass). Red dots exceed ±{THRESHOLDS.skin.warn}.</figcaption>
    </figure>
  );
}

async function Body() {
  await connection();
  const r = await getReport();
  const h = r.headline;
  if (h.renders === 0)
    return <p className="py-24 text-center text-[var(--muted)]">No assays have run yet. This page fills itself from real results only.</p>;
  return (
    <>
      <section className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <Big value={h.productsAssayed} label="pieces assayed" note={`${h.certified} certified · ${h.notReady} not ready`} />
        <Big value={h.renders} label="real try-ons" note={`${h.checked} checked on ${h.panelSize} bodies`} />
        <Big value={h.p50 != null ? `${fmt(h.p50)} s` : "—"} label="median render time" note={`p95 ${fmt(h.p95)} s · n = ${h.latencyN}`} />
        <Big value={h.lighterFails} label="skin-lightening failures" note={`${h.erasures} cultural-marker erasures`} />
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="font-display text-3xl">Did it keep people themselves?</h2>
          <p className="mt-3 text-[var(--muted)]">
            ITA° is a standard skin-tone angle. We measure it on the same skin region before and after each try-on. Positive means the AI rendered the person lighter.
          </p>
        </div>
        <DitaPlot people={r.people.filter((p) => p.n > 0)} />
      </section>

      <section className="mt-20">
        <h2 className="font-display text-3xl">The seven tests, across every checked try-on</h2>
        <table className="mt-6 w-full max-w-3xl text-sm">
          <caption className="sr-only">Pass, warning, fail and unknown counts per test</caption>
          <thead><tr className="border-b border-[var(--rule)] text-left text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]"><th scope="col" className="py-2 font-medium">Test</th><th scope="col" className="py-2 font-medium">Pass rate</th><th scope="col" className="py-2 text-right font-medium">pass · warn · fail · ?</th></tr></thead>
          <tbody>
            {STREAK_IDS.map((id) => {
              const s = r.byStreak[id];
              const known = s.n - s.unknown;
              return (
                <tr key={id} className="border-b border-[var(--rule)]">
                  <th scope="row" className="py-2.5 pr-4 text-left font-medium">{STREAK_LABELS[id]}</th>
                  <td className="w-1/2 py-2.5 pr-4">
                    <div className="flex h-2 w-full overflow-hidden bg-[var(--surface-2)]" aria-hidden>
                      <span style={{ width: pct(s.pass, s.n), background: "var(--st-pass)" }} />
                      <span style={{ width: pct(s.warn, s.n), background: "var(--st-warn)" }} />
                      <span style={{ width: pct(s.fail, s.n), background: "var(--st-fail)" }} />
                    </div>
                    <span className="tabular text-[12px] text-[var(--muted)]">{pct(s.pass, known)} of {known} judged</span>
                  </td>
                  <td className="tabular py-2.5 text-right">{s.pass} · {s.warn} · {s.fail} · {s.unknown}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {r.tuning.length > 0 && (
        <section className="mt-20 grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="font-display text-3xl">Does the title matter?</h2>
            <p className="mt-3 text-[var(--muted)]">The try-on engine reads the product title. A: the brand's own title. B: a structured title built from the Garment Card. C: a repair written for the failing test.</p>
          </div>
          <table className="text-sm">
            <thead><tr className="border-b border-[var(--rule)] text-left text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]"><th className="py-2 font-medium">Variant</th><th className="py-2 font-medium">Renders</th><th className="py-2 font-medium">Won</th><th className="py-2 font-medium">Fails / render</th><th className="py-2 font-medium">Mean colour ΔE</th></tr></thead>
            <tbody>
              {r.tuning.map((t) => (
                <tr key={t.variant} className="tabular border-b border-[var(--rule)]">
                  <td className="py-2.5 font-display text-lg">{t.variant}</td><td>{t.n}</td><td>{t.wins} of {r.tunedAssays}</td><td>{fmt(t.failsPerRender, 2)}</td><td>{fmt(t.meanDE)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {r.gallery.length > 0 && (
        <section className="mt-20">
          <h2 className="font-display text-3xl">What it caught</h2>
          <p className="mt-2 text-[var(--muted)]">Try-ons that would have shipped without a check. All images are AI-generated.</p>
          <ul className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-4">
            {r.gallery.map((g) => (
              <li key={g.renderId}>
                {g.resultUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.resultUrl} alt={`${g.alias} wearing ${g.product}, AI-generated try-on that failed the check`} className="aspect-[3/4] w-full object-cover" />
                )}
                <p className="mt-2 text-[13px] font-medium">{g.product} · {g.alias}</p>
                <p className="text-[12px] text-[var(--st-fail)]">{g.reasons.join(" ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-20 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl">Render latency</h2>
          <table className="mt-4 w-full text-sm">
            <thead><tr className="border-b border-[var(--rule)] text-left text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]"><th className="py-2 font-medium">Kind</th><th className="py-2 font-medium">Queue p50</th><th className="py-2 font-medium">Render p50 / p95</th><th className="py-2 font-medium">Verdict p50</th></tr></thead>
            <tbody>{r.latency.map((l) => (
              <tr key={l.kind} className="tabular border-b border-[var(--rule)]">
                <td className="py-2.5 capitalize">{l.kind}</td><td>{fmt(l.queue.p50)} s</td><td>{fmt(l.render.p50)} / {fmt(l.render.p95)} s <span className="text-[var(--muted)]">n={l.render.n}</span></td><td>{fmt(l.verdict.p50)} s</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div>
          <h2 className="font-display text-3xl">Is the checker right?</h2>
          {r.calibration.n ? (
            <p className="mt-4 text-[var(--muted)]">
              Against <strong className="text-[var(--fg)]">{r.calibration.n}</strong> human labels, verdicts agreed <strong className="text-[var(--fg)]">{pct(r.calibration.agreement! * r.calibration.n, r.calibration.n)}</strong> of the time.
              False KHARA (a human called it unfaithful): <strong className="text-[var(--fg)]">{r.calibration.falseKhara}</strong> of {r.calibration.unfaithfulN}. False alarms: {r.calibration.falseAlarm} of {r.calibration.faithfulN}.
            </p>
          ) : <p className="mt-4 text-[var(--muted)]">Human calibration labels haven't been collected yet, so we make no accuracy claim.</p>}
          <p className="mt-3 text-[12px] text-[var(--muted)]">AI verification spend so far: ${r.spentUsd.toFixed(2)}.</p>
        </div>
      </section>
    </>
  );
}

export default function ReportPage() {
  return (
    <div className="theme-paper min-h-dvh">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-5 pt-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Fairness & Fidelity Report · live</p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl font-medium leading-[1.05] tracking-tight">How faithful is AI try-on for Indian occasion wear — and for whom?</h1>
        <p className="mt-5 max-w-2xl text-[var(--muted)]">Every number below is computed from stored assay results on a small panel (in this demo, licensed stock photos; skin tone marked * was estimated by the team). Small n is stated, not hidden. Thresholds version {THRESHOLDS.VERSION}.</p>
        <div className="mt-14">
          <Suspense fallback={<div className="skeleton h-40" />}><Body /></Suspense>
        </div>
        <section className="mt-24 max-w-3xl border-t border-[var(--rule)] pt-10">
          <h2 className="font-display text-3xl">Method</h2>
          <ul className="mt-4 space-y-2 text-[15px] leading-relaxed text-[var(--muted)]">
            <li><strong className="text-[var(--fg)]">Colour</strong>: CIEDE2000 between product and garment palettes (k-means in CIELAB, lightness down-weighted for lighting). Pass ≤ {THRESHOLDS.colour.pass}.</li>
            <li><strong className="text-[var(--fg)]">Skin</strong>: ITA° change on the same skin region. Pass within ±{THRESHOLDS.skin.pass}.</li>
            <li><strong className="text-[var(--fg)]">Body</strong>: waist and hip width relative to shoulders, before vs after; narrowing below {THRESHOLDS.body.pass} warns.</li>
            <li><strong className="text-[var(--fg)]">Face</strong>: structural similarity of a 64 px grey head crop, plus an AI artifact check. No face recognition, no embeddings.</li>
            <li><strong className="text-[var(--fg)]">Length, details, cultural markers</strong>: judged by Claude against the brand's Garment Card, marked “AI-judged”.</li>
            <li><strong className="text-[var(--fg)]">Certification</strong>: at least {THRESHOLDS.certify.minRenders} bodies, no skin, body or cultural failure on anyone, and ≥ {Math.round(THRESHOLDS.certify.minKharaShare * 100)}% KHARA.</li>
            <li>Skin tone on the panel is self-reported (Monk Skin Tone). We never infer age, ethnicity or religion.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
