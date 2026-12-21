import Link from "next/link";
import { Wordmark } from "./brand";

/** Header for the paper surfaces (store, report, judge, privacy). */
export function SiteHeader({ store = false }: { store?: boolean }) {
  return (
    <header className="border-b border-[var(--rule)]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        {store ? (
          <Link href="/store" className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold tracking-tight">Khara</span>
            <span className="hidden text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] sm:inline">occasion wear · demo store</span>
          </Link>
        ) : <Wordmark />}
        <nav aria-label="Site" className="flex items-center gap-5 text-[13px] text-[var(--muted)]">
          <Link className="hover:text-[var(--fg)]" href="/how">How it works</Link>
          <Link className="hover:text-[var(--fg)]" href="/report">Report</Link>
          {store ? <Link className="hover:text-[var(--fg)]" href="/">Kasauti</Link> : <Link className="hover:text-[var(--fg)]" href="/store">Store</Link>}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-[var(--rule)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-[12px] text-[var(--muted)]">
        <span>Kasauti — try-on readiness and fairness certification, built on Clothsy AI. Khara is a demo store.</span>
        <span className="flex gap-4">
          <Link className="hover:text-[var(--fg)]" href="/privacy">Privacy & consent</Link>
          <Link className="hover:text-[var(--fg)]" href="/judge">For judges</Link>
          <Link className="hover:text-[var(--fg)]" href="/console">Brand console</Link>
        </span>
      </div>
    </footer>
  );
}
