import { SiteFooter, SiteHeader } from "@/components/site-header";
import { StreakGlyph } from "@/components/kasauti/streaks";
import { STREAK_IDS, STREAK_LABELS, type Streaks } from "@/lib/kasauti/types";
import { THRESHOLDS as T } from "@/lib/kasauti/thresholds";

export const metadata = { title: "How it works", description: "The Kasauti method: title tuning, a diverse reference panel, seven checks and a fairness gate." };

const EXPLAIN: Record<(typeof STREAK_IDS)[number], [string, string]> = {
  colour: ["Is it the same colour?", `Garment colours are clustered in CIELAB and compared with CIEDE2000, lightness down-weighted so studio light doesn't count as a new colour. Pass ≤ ${T.colour.pass}, warn ≤ ${T.colour.warn}.`],
  length: ["Is the hem where it should be?", "Judged by Claude against the Garment Card's length (cropped → floor). One step off warns; two fails."],
  details: ["Is anything missing?", "The dupatta, the jacket, the zari border, the closure. Judged by Claude; anything hidden by the pose counts as unknown, never as a pass."],
  skin: ["Did it change their skin tone?", `ITA° of the lit face skin (75th percentile, so shadows don't count as skin tone), before and after. Within ±${T.skin.pass} passes; beyond ±${T.skin.warn} fails. Direction is reported: lighter or darker.`],
  body: ["Did it reshape their body?", `Waist and hip width relative to the shoulders, skipped where the arms touch that line. Only narrowing counts — a flared lehenga is meant to widen. Below ${T.body.warn} fails.`],
  face: ["Is it still them?", `Claude looks for a changed face and AI artifacts like extra hands. A 64 px grey head-crop SSIM flags big changes (below ${T.face.ssimReview}) for review; on its own it is too alignment-sensitive to fail anyone. No face recognition and no embeddings.`],
  cultural: ["Did it erase who they are?", "Bindi, sindoor, mehndi, turban, headscarf, glasses. If a marker was there before and is gone or altered after, it fails — and blocks certification."],
};

const demo = Object.fromEntries(STREAK_IDS.map((id, i) => [id, { status: i === 2 ? "fail" : i === 1 ? "warn" : "pass", detail: "" }])) as Streaks;

export default function How() {
  return (
    <div className="theme-paper min-h-dvh">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-4xl px-5 pt-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Method</p>
        <h1 className="mt-3 font-display text-5xl font-medium leading-[1.05] tracking-tight">Rub it on the stone before you sell it.</h1>
        <p className="mt-6 text-[17px] leading-relaxed text-[var(--muted)]">
          A <em>kasauti</em> is the black touchstone a jeweller rubs gold on: the streak's colour tells whether the gold is <em>khara</em> — pure. Kasauti does the same for AI try-on. Before a piece gets a try-on button, it is rendered on a small panel of real people and every result is checked.
        </p>

        <section className="mt-16">
          <h2 className="font-display text-3xl">1 · Tune the title</h2>
          <p className="mt-3 leading-relaxed text-[var(--muted)]">
            Clothsy's try-on reads the product title. We race the brand's own title (A) against a structured one built from the Garment Card (B) on the reference body. If the winner still drops something — a dupatta, the length — we write a targeted repair (C) and try once more. The winning title is what shoppers' try-ons use.
          </p>
        </section>
        <section className="mt-14">
          <h2 className="font-display text-3xl">2 · Test on the panel</h2>
          <p className="mt-3 leading-relaxed text-[var(--muted)]">
            The winner is rendered on every active panel member: adults of different skin tones and builds. In production these are consenting volunteers who choose their own Monk Skin Tone; this hackathon demo uses licensed Pexels stock photos, with skin tone estimated by the team and marked *. Renders start as fast as Clothsy's limits allow (11 per minute, with headroom), and each tile shows real timings.
          </p>
        </section>
        <section className="mt-14">
          <h2 className="font-display text-3xl">3 · Seven checks</h2>
          <div className="mt-4 flex items-center gap-4 text-[13px] text-[var(--muted)]"><StreakGlyph streaks={demo} size={22} animate={false} /> three for the garment, a gap, four for the person</div>
          <dl className="mt-6 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {STREAK_IDS.map((id) => (
              <div key={id} className="grid gap-2 py-5 md:grid-cols-[160px_1fr]">
                <dt className="font-display text-xl">{STREAK_LABELS[id]}</dt>
                <dd><p className="font-medium">{EXPLAIN[id][0]}</p><p className="mt-1 text-[15px] leading-relaxed text-[var(--muted)]">{EXPLAIN[id][1]}</p></dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[14px] text-[var(--muted)]">Colour, skin, body and face are measured on your device with MediaPipe. Length, details and cultural markers are judged by Claude under a hard spending cap, and are labelled “AI-judged”.</p>
        </section>
        <section className="mt-14">
          <h2 className="font-display text-3xl">4 · Certify — with a fairness gate</h2>
          <p className="mt-3 leading-relaxed text-[var(--muted)]">
            KHARA needs at least {T.certify.minRenders} bodies and ≥ {Math.round(T.certify.minKharaShare * 100)}% faithful results. And one rule can't be averaged away: <strong className="text-[var(--fg)]">if the try-on lightens, reshapes or erases anyone on the panel, the piece is not certified</strong>, however well it did on everyone else.
          </p>
        </section>
        <section className="mt-14">
          <h2 className="font-display text-3xl">What we don't claim</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-[var(--muted)]">
            <li>A small panel is evidence, not proof. Every number in the report carries its n.</li>
            <li>AI-judged checks can be wrong. We publish agreement with human labels once they exist — and say so when they don't.</li>
            <li>Nothing is faked: no simulated progress, no reordered tiles, and recorded content is always labelled “Recorded”.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
