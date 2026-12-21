"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { RenderView } from "@/lib/render/engine";
import type { PanelView } from "@/lib/kasauti/queries";
import type { CertifySummary, TitleVariant } from "@/lib/kasauti/types";
import { RenderTile } from "./render-tile";
import { SealStamp } from "./seal";

export type AssayPayload = {
  assay: { id: string; productId: string; status: string; titleVariants: TitleVariant[]; titleUsed: string | null; summary: CertifySummary | null; startedAt: string; finishedAt: string | null };
  renders: RenderView[];
  panel: PanelView[];
};

const STEP: Record<string, string> = {
  tuning: "Tuning the title on the reference body",
  repairing: "Repairing the title",
  fanning_out: "Testing on the whole panel",
  checking: "Checking",
  done: "Done",
  aborted: "Stopped",
};

/** Live (or recorded) assay: Title Tuner strip → Panel row → Decision. Tiles appear in real arrival order. */
export function AssayView({ assayId, initial, live = true, recorded = false, autoCheck = false, onDone }: {
  assayId: string; initial?: AssayPayload | null; live?: boolean; recorded?: boolean; autoCheck?: boolean; onDone?: () => void;
}) {
  const [data, setData] = useState<AssayPayload | null>(initial ?? null);
  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const d = await api<AssayPayload>(`/api/assays/${assayId}${recorded ? "?replay=1" : ""}`);
        if (stop) return;
        setData(d);
        if (d.assay.status === "done" || d.assay.status === "aborted") return onDone?.();
      } catch { /* retry */ }
      if (live && !stop) t = setTimeout(tick, 4000);
    };
    tick();
    return () => { stop = true; clearTimeout(t); };
  }, [assayId, live, recorded, onDone]);

  if (!data) return <div className="skeleton h-64" aria-busy="true" />;
  const { assay, renders, panel } = data;
  const alias = new Map(panel.map((m) => [m.id, m]));
  const tune = renders.filter((r) => r.kind === "tune" || r.kind === "repair");
  const fan = renders.filter((r) => r.kind === "assay");
  const winner = assay.titleUsed;
  const refMember = tune[0]?.panelMemberId ? alias.get(tune[0].panelMemberId) : null;
  const tileLive = live && !recorded;
  // In the panel row the reference body shows its winning tune render.
  const winningTune = tune.find((r) => r.titleUsed === winner && r.status === "success");
  const panelRow = [...(winningTune && assay.status !== "tuning" && assay.status !== "repairing" ? [winningTune] : []), ...fan];

  return (
    <div className="space-y-10">
      <div className="flex items-center gap-3 text-[13px]" aria-live="polite">
        <span className={`h-2 w-2 rotate-45 ${assay.status === "done" ? "bg-gold" : assay.status === "aborted" ? "bg-[var(--st-fail)]" : "animate-pulse bg-amber"}`} aria-hidden />
        <span className="font-medium">{STEP[assay.status] ?? assay.status}</span>
        {recorded && <span className="bg-[var(--color-stone)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold ring-1 ring-gold/40">Recorded · replayed from stored results</span>}
      </div>

      <section aria-labelledby={`tt-${assayId}`}>
        <h3 id={`tt-${assayId}`} className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
          Title Tuner {refMember && <span className="normal-case tracking-normal">· on {refMember.alias}</span>}
        </h3>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {assay.titleVariants.map((v) => {
            const r = renders.find((x) => x.id === v.renderId);
            return (
              <div key={v.renderId} className={v.title === winner && assay.status !== "tuning" ? "ring-1 ring-gold ring-offset-4 ring-offset-[var(--bg)]" : ""}>
                <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
                  <span className="grid h-5 w-5 place-items-center border border-[var(--rule)] font-display text-[12px]">{v.variant}</span>
                  {v.variant === "A" ? "Brand title" : v.variant === "B" ? "Structured" : "Repaired"}
                  {v.title === winner && assay.status !== "tuning" && <span className="text-gold">· winner</span>}
                </p>
                <RenderTile renderId={v.renderId} initial={r} live={tileLive} recorded={recorded} autoCheck={autoCheck}
                  label={refMember?.alias ?? "Reference"} sublabel={`“${v.title}”`} alt={`${refMember?.alias ?? "Reference body"} wearing the piece with title variant ${v.variant}, AI-generated try-on`} />
              </div>
            );
          })}
        </div>
      </section>

      {(panelRow.length > 0 || assay.status === "fanning_out") && (
        <section aria-labelledby={`pr-${assayId}`}>
          <h3 id={`pr-${assayId}`} className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Panel · title used: <span className="normal-case tracking-normal text-[var(--fg)]">“{winner}”</span></h3>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {panelRow.map((r) => {
              const m = r.panelMemberId ? alias.get(r.panelMemberId) : null;
              return (
                <RenderTile key={r.id} renderId={r.id} initial={r} live={tileLive} recorded={recorded} autoCheck={autoCheck}
                  label={m?.alias ?? "Panel"} sublabel={m ? `MST ${m.mst} (${m.mstSelfReported ? "self-reported" : "estimated"}) · ${m.bodyDescriptor}` : undefined}
                  alt={`${m?.alias ?? "Panel member"} wearing the piece, AI-generated try-on`} />
              );
            })}
          </div>
        </section>
      )}

      {assay.summary && <Decision summary={assay.summary} date={assay.finishedAt} />}
    </div>
  );
}

export function Decision({ summary, date }: { summary: CertifySummary; date: string | null }) {
  const r = summary.readiness;
  if (summary.outcome === "certified")
    return (
      <section className="flex items-center gap-6 border border-gold/50 bg-gold/[0.06] p-6">
        <SealStamp size={104} date={date ?? undefined} />
        <div>
          <p className="font-display text-2xl">Certified for try-on</p>
          <p className="mt-1 text-[var(--muted)]">Faithful on <strong className="text-[var(--fg)]">{r.khara} of {r.total}</strong> bodies, with no fairness failures. {summary.reasons[0] && `Watch: ${summary.reasons[0].toLowerCase()}.`}</p>
        </div>
      </section>
    );
  return (
    <section className="border border-[var(--st-fail)]/50 bg-[var(--st-fail)]/[0.06] p-6">
      <p className="font-display text-2xl">{summary.outcome === "insufficient_data" ? "Not enough evidence yet" : "Not ready for try-on"}</p>
      <ul className="mt-2 space-y-1 text-[var(--muted)]">
        {summary.reasons.map((x) => <li key={x}>— {x}</li>)}
      </ul>
      <p className="mt-3 text-[13px] text-[var(--muted)]">Shoppers will see product photos only. We'd rather show nothing than something untrue.</p>
    </section>
  );
}
