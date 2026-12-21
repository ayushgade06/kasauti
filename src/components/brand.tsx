import Link from "next/link";
import { cn } from "@/lib/cn";

/** Wordmark: कसौटी over KASAUTI. Hindi is always glossed (the title attribute + sr text). */
export function Wordmark({ className, href = "/", compact = false }: { className?: string; href?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("group inline-flex items-baseline gap-2.5 leading-none", className)} aria-label="Kasauti home">
      <TouchstoneMark className="h-5 w-5 translate-y-[3px] text-gold" />
      {!compact && <span lang="hi" className="font-deva text-[1.35rem] text-[var(--fg)]" title="kasauti: touchstone">कसौटी</span>}
      <span className="font-display text-[0.8rem] font-semibold uppercase tracking-[0.28em] text-[var(--muted)] group-hover:text-[var(--fg)] transition-colors">Kasauti</span>
    </Link>
  );
}

/** A touchstone with one gold streak rubbed across it. */
export function TouchstoneMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" fill="#141312" stroke="currentColor" strokeOpacity="0.35" />
      <path d="M7 16.5 L16.5 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M9.5 18 L18 9.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
