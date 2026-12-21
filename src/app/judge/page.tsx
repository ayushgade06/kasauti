import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { replayAssay } from "@/lib/kasauti/queries";
import { getActor } from "@/lib/session";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Replay } from "./replay";
import { JudgeCode } from "./judge-code";

export const metadata = { title: "For judges", description: "What to try in Kasauti, in three steps — a recorded assay for everyone, live renders with a judge code." };

async function Status() {
  await connection();
  const actor = await getActor();
  return actor.kind === "judge"
    ? <p className="text-[15px]">Code <strong>{actor.quota.label}</strong> is active · <strong className="tabular">{actor.quota.left}</strong> live renders left. <Link href="/console" className="text-gold-deep underline underline-offset-4">Open the console →</Link></p>
    : actor.kind === "admin" ? <p className="text-[15px]">Signed in as admin. <Link href="/console" className="text-gold-deep underline underline-offset-4">Open the console →</Link></p>
    : <JudgeCode />;
}

async function ReplaySection() {
  await connection();
  const r = await replayAssay();
  if (!r) return <p className="text-[var(--muted)]">No assay has been recorded yet.</p>;
  return <Replay assayId={r.assayId} product={{ name: r.product.name, imageUrl: r.product.imageUrl, brandTitle: r.product.brandTitle }} />;
}

export default function JudgePage() {
  return (
    <div className="theme-paper min-h-dvh">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-5 pt-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">For judges</p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl font-medium leading-[1.05] tracking-tight">Three things to try, in about five minutes.</h1>
        <ol className="mt-12 grid gap-8 md:grid-cols-3">
          {[
            ["Watch a recorded assay", "A real assay replayed from stored results: two titles race on one body, the winner runs on the whole panel, and every result is checked seven ways. Free — no credits used."],
            ["Run a live assay", "Redeem your code, open the console, add a piece (or use one of ours) and run it. You'll see real Clothsy renders arrive in real order, with real timings."],
            ["Try it on in the store", "Open a certified piece in the Khara store and try it on yourself. Your photo isn't stored; delete everything with one tap."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t border-ink pt-4">
              <span className="font-display text-4xl text-gold-deep">{i + 1}</span>
              <p className="mt-2 font-display text-xl">{t}</p>
              <p className="mt-2 text-[14px] leading-relaxed text-[var(--muted)]">{d}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 border border-[var(--rule)] bg-[var(--surface)] p-6">
          <Suspense fallback={<div className="skeleton h-11 w-80" />}><Status /></Suspense>
        </div>
        <section className="mt-20" aria-labelledby="replay-h">
          <h2 id="replay-h" className="font-display text-3xl">Recorded assay</h2>
          <div className="mt-6"><Suspense fallback={<div className="skeleton h-64" />}><ReplaySection /></Suspense></div>
        </section>
        <p className="mt-16 text-[14px] text-[var(--muted)]">
          More: <Link className="underline underline-offset-4" href="/how">how it works</Link> · <Link className="underline underline-offset-4" href="/report">the live report</Link> · <Link className="underline underline-offset-4" href="/privacy">privacy & consent</Link>{process.env.NEXT_PUBLIC_REPO_URL && <> · <a className="underline underline-offset-4" href={process.env.NEXT_PUBLIC_REPO_URL}>source & README</a></>}
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
