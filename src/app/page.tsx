import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { SiteFooter } from "@/components/site-header";
import { getReport } from "@/lib/kasauti/report-data";

async function Stats() {
  await connection();
  const h = (await getReport()).headline;
  if (!h.renders) return <p className="text-[13px] text-[var(--muted)]">Live numbers appear here after the first assay.</p>;
  const items = [
    [h.productsAssayed, "pieces assayed"], [h.renders, "real try-ons"], [h.p50 != null ? `${h.p50.toFixed(1)} s` : "—", "median render"],
    [h.certified, "certified"], [h.lighterFails, "skin-lightening fails"],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-4">
      {items.map(([v, l]) => (
        <div key={l}>
          <dt className="sr-only">{l}</dt>
          <dd className="tabular font-display text-3xl text-[var(--fg)]">{v}</dd>
          <dd className="text-[12px] text-[var(--muted)]">{l}</dd>
        </div>
      ))}
    </dl>
  );
}

function Streak() {
  return (
    <svg viewBox="0 0 600 120" className="pointer-events-none absolute -right-24 top-24 hidden w-[680px] opacity-90 lg:block" aria-hidden>
      <defs>
        <linearGradient id="streak" x1="0" x2="1">
          <stop offset="0" stopColor="#d4af37" stopOpacity="0" />
          <stop offset="0.25" stopColor="#f0d47a" />
          <stop offset="1" stopColor="#d4af37" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <path d="M10 100 C 160 70, 330 40, 590 14" stroke="url(#streak)" strokeWidth="9" strokeLinecap="round" fill="none"
        style={{ strokeDasharray: 640, strokeDashoffset: 640, animation: "streak-draw 1.4s var(--ease-out-quint) 300ms forwards", ["--len" as string]: 640 }} />
      <path d="M60 112 C 210 86, 360 60, 560 38" stroke="#d4af37" strokeOpacity="0.25" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function Landing() {
  return (
    <>
      <div className="theme-stone stone-grain relative overflow-hidden">
        <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <nav aria-label="Site" className="flex items-center gap-5 text-[13px] text-[var(--muted)]">
            <Link className="hover:text-[var(--fg)]" href="/how">How it works</Link>
            <Link className="hover:text-[var(--fg)]" href="/report">Report</Link>
            <Link className="hover:text-[var(--fg)]" href="/console">Console</Link>
          </nav>
        </header>
        <Streak />
        <main id="main" className="relative mx-auto max-w-6xl px-5 pb-20 pt-24 md:pt-32">
          <p className="text-[12px] font-semibold uppercase tracking-[0.24em] text-gold">
            <span lang="hi" className="font-deva text-[15px] normal-case tracking-normal">कसौटी</span> · the touchstone jewellers rub gold on to prove it's real
          </p>
          <h1 className="mt-6 max-w-4xl font-display text-[clamp(2.6rem,6.5vw,5.4rem)] font-medium leading-[0.98] tracking-[-0.02em]">
            AI try-on can lie. <span className="text-gold">Kasauti</span> finds out before your shoppers do.
          </h1>
          <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-[var(--muted)]">
            Try-on readiness and fairness certification for Indian occasion wear, built on Clothsy AI. Every piece is tested on a panel of people with different skin tones and builds before a single shopper sees it.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/judge" variant="primary" size="lg">Watch a recorded assay</ButtonLink>
            <ButtonLink href="/store" variant="secondary" size="lg">Visit the demo store <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink>
          </div>
          <div className="mt-20 border-t border-[var(--rule)] pt-6">
            <Suspense fallback={<div className="h-14" />}><Stats /></Suspense>
          </div>
        </main>
      </div>

      <div className="theme-paper">
        <section className="mx-auto max-w-6xl px-5 py-24" aria-labelledby="how-h">
          <h2 id="how-h" className="font-display text-4xl font-medium tracking-tight">How it works</h2>
          <ol className="mt-10 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {[
              ["Assay", "Two product titles race on a reference body; the winner is tried on everyone on the panel — different skin tones, different builds, adults only."],
              ["Check", "Each try-on is rubbed against seven tests: colour, length and details of the garment; and skin tone, body shape, identity and cultural markers of the person."],
              ["Certify", "A piece earns the KHARA seal only if it's faithful on most bodies and fails nobody on skin, shape or culture. Only certified pieces get a try-on button."],
            ].map(([t, d], i) => (
              <li key={t} className="grid gap-4 py-8 md:grid-cols-[80px_220px_1fr]">
                <span className="tabular font-display text-3xl text-gold-deep">0{i + 1}</span>
                <span className="font-display text-2xl">{t}</span>
                <p className="max-w-2xl text-[16px] leading-relaxed text-[var(--muted)]">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-10 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">
            Why it matters: for a wedding lehenga, a try-on that drops the dupatta, shortens the hem or lightens the bride's skin isn't a small bug. It's a returned order — or a shopper told she should look like someone else. <Link href="/how" className="text-[var(--fg)] underline underline-offset-4">Read the method →</Link>
          </p>
        </section>
        <SiteFooter />
      </div>
    </>
  );
}
