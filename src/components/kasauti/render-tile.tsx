"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { api, useElapsed, useRenderPoll } from "@/lib/client";
import { compareResult } from "@/lib/vision/analyze";
import type { RenderView } from "@/lib/render/engine";
import type { GarmentCard, Palette, PersonBaseline } from "@/lib/kasauti/types";
import { cn } from "@/lib/cn";
import { StreakGlyph, VerdictBadge } from "./streaks";
import { SealStamp } from "./seal";

/** Measures a finished panel render in this browser and submits the check (once per render per page). */
function useAutoCheck(view: RenderView | null, enabled: boolean) {
  const started = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "measuring" | "verifying" | "error">("idle");
  useEffect(() => {
    if (!enabled || !view || view.status !== "success" || view.check || !view.resultUrl || started.current === view.id) return;
    started.current = view.id;
    (async () => {
      try {
        setState("measuring");
        const ctx = await api<{ card: GarmentCard; palette: Palette; baseline: PersonBaseline }>(`/api/renders/${view.id}/context`);
        const cv = await compareResult(view.resultUrl!, ctx.baseline, ctx.palette, ctx.card);
        setState("verifying");
        await api(`/api/renders/${view.id}/check`, { method: "POST", json: { cv } });
        setState("idle");
      } catch {
        setState("error");
      }
    })();
  }, [enabled, view]);
  return state;
}

const STAGE: Record<string, string> = { queued: "In line", starting: "Starting", pending: "Dressing", processing: "Dressing" };

export function RenderTile({
  renderId, initial, label, sublabel, alt, live = true, autoCheck = false, recorded = false, size = "md", onView,
}: {
  renderId: string; initial?: RenderView | null; label: string; sublabel?: string; alt: string;
  live?: boolean; autoCheck?: boolean; recorded?: boolean; size?: "sm" | "md"; onView?: (v: RenderView) => void;
}) {
  const polled = useRenderPoll(live ? renderId : null, { untilChecked: true, initial });
  const view = live ? polled : initial ?? null;
  const checkState = useAutoCheck(view, autoCheck);
  const elapsed = useElapsed(view?.timings.startedAt ?? view?.timings.createdAt, view?.timings.completedAt);
  useEffect(() => { if (view && onView) onView(view); }, [view, onView]);

  const status = view?.status ?? "queued";
  const done = status === "success";
  const verdict = view?.check?.verdict;
  return (
    <figure className="group relative flex flex-col">
      <div className={cn("relative overflow-hidden rounded-[2px] border border-[var(--rule)] bg-[var(--surface)]", size === "sm" ? "aspect-[3/4]" : "aspect-[3/4]")}>
        {done && view?.resultUrl ? (
          // Served byte-exact (keeps the AI-generated label); not optimised on purpose.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={view.resultUrl} alt={alt} className="h-full w-full object-cover animate-[fadein_300ms_ease-out]" />
        ) : status === "failed" || status === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
            <AlertTriangle className="h-5 w-5 text-[var(--st-fail)]" aria-hidden />
            <p className="text-[13px] font-medium">{status === "failed" ? "The engine couldn't dress this one" : "Couldn't start"}</p>
            <p className="text-[12px] text-[var(--muted)]">{view?.error?.message}</p>
          </div>
        ) : (
          <div className="skeleton flex h-full flex-col items-center justify-end p-3">
            <p className="tabular text-[12px] font-medium text-[var(--muted)]" aria-live="polite">
              {STAGE[status] ?? "Working"}{status !== "queued" && elapsed != null ? <>… {elapsed.toFixed(1)} s</> : null}
            </p>
          </div>
        )}
        {recorded && <span className="absolute left-0 top-2 bg-[var(--color-stone)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">Recorded</span>}
        {verdict === "khara" && <SealStamp size={56} className="absolute -bottom-1 -right-1" stamp={live} />}
        {done && <span className="absolute bottom-1.5 left-1.5 bg-black/55 px-1.5 py-0.5 text-[10px] text-white/90">AI-generated try-on</span>}
      </div>
      <figcaption className="mt-2 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-semibold">{label}</span>
          {view?.timings.renderMs != null && <span className="tabular text-[11px] text-[var(--muted)]">{(view.timings.renderMs / 1000).toFixed(1)} s</span>}
        </div>
        {sublabel && <p className="line-clamp-2 text-[12px] leading-snug text-[var(--muted)]" title={sublabel}>{sublabel}</p>}
        <div className="flex min-h-5 items-center justify-between gap-2">
          {view?.check ? (
            <>
              <StreakGlyph streaks={view.check.streaks} size={14} animate={live} />
              <VerdictBadge verdict={view.check.verdict} className="!text-[10px]" />
            </>
          ) : done ? (
            <span className="text-[11px] text-[var(--muted)]">
              {checkState === "measuring" ? "Checking colour & shape…" : checkState === "verifying" ? "Checking details & it's still them…" : checkState === "error" ? "Check failed — reload to retry" : "Awaiting check"}
            </span>
          ) : null}
        </div>
      </figcaption>
    </figure>
  );
}
