"use client";
import { useState } from "react";
import { Check, X, Minus, HelpCircle, ChevronDown, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { STREAK_IDS, STREAK_LABELS, PRODUCT_STREAKS, type Streaks, type StreakStatus, type Verdict } from "@/lib/kasauti/types";

const COLOR: Record<StreakStatus, string> = { pass: "var(--st-pass)", warn: "var(--st-warn)", fail: "var(--st-fail)", unknown: "var(--st-unknown)" };
const WORD: Record<StreakStatus, string> = { pass: "pass", warn: "warning", fail: "fail", unknown: "unknown" };

/**
 * Seven short diagonal strokes, like gold rubbed on a touchstone: Colour, Length, Details | Skin, Body, Face, Cultural.
 * Pass draws in gold; a fail is a broken stroke; never colour-only (shapes differ and the label is spoken).
 */
export function StreakGlyph({ streaks, size = 18, animate = true, className }: { streaks: Streaks | null; size?: number; animate?: boolean; className?: string }) {
  const w = size * 3.4;
  const label = streaks ? STREAK_IDS.map((id) => `${STREAK_LABELS[id]}: ${WORD[streaks[id].status]}`).join(", ") : "Not checked yet";
  return (
    <svg viewBox="0 0 68 20" width={w} height={size} role="img" aria-label={label} className={cn("shrink-0 overflow-visible", className)}>
      <title>{label}</title>
      {STREAK_IDS.map((id, i) => {
        const st = streaks?.[id].status;
        const x = 4 + i * 8.6 + (i >= PRODUCT_STREAKS.length ? 5 : 0);
        const common = { stroke: st ? COLOR[st] : "var(--rule)", strokeWidth: 2.6, strokeLinecap: "round" as const };
        if (st === "fail")
          return (
            <g key={id} {...common}>
              <line x1={x} y1={17} x2={x + 2.4} y2={12} />
              <line x1={x + 3.6} y1={8.6} x2={x + 6} y2={3} />
            </g>
          );
        return (
          <line
            key={id} x1={x} y1={17} x2={x + 6} y2={3} {...common}
            strokeDasharray={st === "unknown" ? "1.6 3" : st === "warn" ? "7 3" : 16}
            style={animate && st === "pass" ? { strokeDashoffset: 16, animation: `streak-draw 180ms var(--ease-out-quint) ${i * 60}ms forwards`, ["--len" as string]: 16 } : undefined}
            opacity={st ? 1 : 0.9}
          />
        );
      })}
    </svg>
  );
}

const ICON: Record<StreakStatus, typeof Check> = { pass: Check, warn: Minus, fail: X, unknown: HelpCircle };

export function StatusMark({ status }: { status: StreakStatus }) {
  const Icon = ICON[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: COLOR[status] }}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
      {WORD[status]}
    </span>
  );
}

/** Expandable list of the 7 checks with values and plain-language explanations. */
export function StreakList({ streaks, defaultOpen = false }: { streaks: Streaks; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="text-sm">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 py-2 text-left text-[13px] font-medium text-[var(--muted)] hover:text-[var(--fg)]">
        <span className="flex items-center gap-3"><StreakGlyph streaks={streaks} size={14} animate={false} /> The Kasauti Check · 7 tests</span>
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <dl className="divide-y divide-[var(--rule)] border-t border-[var(--rule)]">
          {STREAK_IDS.map((id, i) => (
            <div key={id} className={cn("grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 py-2.5", i === PRODUCT_STREAKS.length && "border-t-2 !border-t-[var(--rule)]")}>
              <dt className="flex items-center gap-2 font-medium">
                {STREAK_LABELS[id]}
                {streaks[id].aiJudged && <span title="Judged by an AI model (Claude), calibrated against human labels" className="inline-flex items-center gap-0.5 text-[10px] uppercase tracking-wider text-[var(--muted)]"><Sparkles className="h-3 w-3" aria-hidden />AI-judged</span>}
              </dt>
              <dd className="row-span-2 self-center text-right"><StatusMark status={streaks[id].status} /></dd>
              <dd className="col-start-1 text-[13px] text-[var(--muted)]">
                {streaks[id].detail}
                {streaks[id].value && <span className="tabular ml-1.5 text-[12px] opacity-80">· {streaks[id].value}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

const VERDICT: Record<Verdict, { label: string; sub: string; color: string }> = {
  khara: { label: "Khara", sub: "verified faithful", color: "var(--st-pass)" },
  caution: { label: "Caution", sub: "minor differences", color: "var(--st-warn)" },
  not_faithful: { label: "Not faithful", sub: "", color: "var(--st-fail)" },
  unchecked: { label: "Couldn't verify", sub: "", color: "var(--st-unknown)" },
};

export function VerdictBadge({ verdict, className }: { verdict: Verdict; className?: string }) {
  const v = VERDICT[verdict];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]", className)} style={{ color: v.color }}>
      <span className="h-1.5 w-1.5 rotate-45" style={{ background: v.color }} aria-hidden />
      {v.label}{v.sub && <span className="font-normal normal-case tracking-normal opacity-80">· {v.sub}</span>}
    </span>
  );
}
