"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, X, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { api, errMsg } from "@/lib/client";
import { analyzePerson, prepareUpload } from "@/lib/vision/analyze";
import type { GateResult } from "@/lib/vision/gates";
import type { PanelView } from "@/lib/kasauti/queries";

/** Monk Skin Tone scale swatches (Google, CC-BY 4.0), shown so members can self-report. */
export const MST = ["#f6ede4", "#f3e7db", "#f7ead0", "#eadaba", "#d7bd96", "#a07e56", "#825c43", "#604134", "#3a312a", "#292420"];

export function MstChip({ mst, selfReported = true }: { mst: number; selfReported?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)]" title={selfReported ? "Monk Skin Tone, self-reported by the panel member" : "Monk Skin Tone, estimated by the Kasauti team (licensed stock photo, not self-reported)"}>
      <span className="h-3 w-3 rounded-full ring-1 ring-[var(--rule)]" style={{ background: MST[mst - 1] }} aria-hidden />
      MST {mst}{!selfReported && "*"}
    </span>
  );
}

function Gates({ gates }: { gates: GateResult[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
      {gates.map((g) => (
        <li key={g.id} data-value={g.value?.toFixed(2)} className={g.pass ? "text-[var(--st-pass)]" : "text-[var(--st-fail)]"} title={g.pass ? undefined : g.fix}>
          {g.pass ? <Check className="mr-1 inline h-3 w-3" aria-hidden /> : <X className="mr-1 inline h-3 w-3" aria-hidden />}
          {g.label}{!g.pass && <span className="block pl-4 text-[var(--muted)]">{g.fix}</span>}
        </li>
      ))}
    </ul>
  );
}

async function measure(id: string, photoUrl: string) {
  const a = await analyzePerson(photoUrl);
  await api(`/api/panel/${id}/baseline`, { method: "POST", json: { baseline: a.baseline } });
  return a.gates;
}

export function PanelManager({ panel, isAdmin }: { panel: PanelView[]; isAdmin: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [measuring, setMeasuring] = useState<string | null>(null);
  const [gates, setGates] = useState<Record<string, GateResult[]>>({});

  return (
    <>
      <ul className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        {panel.map((m) => (
          <li key={m.id} className={m.active ? "" : "opacity-50"}>
            <div className="relative aspect-[3/4] overflow-hidden rounded-[2px] border border-[var(--rule)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.photoUrl} alt={`${m.alias}, panel member photo`} className="h-full w-full object-cover" />
              {m.isReference && <span className="absolute left-0 top-2 flex items-center gap-1 bg-gold px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink"><Star className="h-3 w-3" aria-hidden />Reference</span>}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-medium">{m.alias}</span>
              <MstChip mst={m.mst} selfReported={m.mstSelfReported} />
            </div>
            <p className="text-[12px] text-[var(--muted)]">{m.bodyDescriptor}</p>
            {m.sourceUrl && <a href={m.sourceUrl} target="_blank" rel="noreferrer" className="text-[11px] text-[var(--muted)] underline underline-offset-2 hover:text-[var(--fg)]">Licensed stock photo · source</a>}
            <p className="mt-1 text-[11px]">
              {m.hasBaseline ? <span className="text-[var(--st-pass)]">Baseline measured</span> : <span className="text-[var(--st-warn)]">No baseline yet</span>}
            </p>
            {gates[m.id] && <div className="mt-2"><Gates gates={gates[m.id]} /></div>}
            {isAdmin && (
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                <button className="text-gold hover:underline disabled:opacity-50" disabled={measuring === m.id} onClick={async () => {
                  setMeasuring(m.id);
                  try { const g = await measure(m.id, m.photoUrl); setGates((s) => ({ ...s, [m.id]: g })); router.refresh(); }
                  catch (e) { toast.error(errMsg(e)); } finally { setMeasuring(null); }
                }}>{measuring === m.id ? "Measuring…" : m.hasBaseline ? "Re-measure" : "Measure"}</button>
                {!m.isReference && <button className="text-[var(--muted)] hover:text-[var(--fg)]" onClick={async () => { await api(`/api/panel/${m.id}`, { method: "PATCH", json: { isReference: true } }); router.refresh(); }}>Make reference</button>}
                <button className="text-[var(--muted)] hover:text-[var(--fg)]" onClick={async () => { await api(`/api/panel/${m.id}`, { method: "PATCH", json: { active: !m.active } }); router.refresh(); }}>{m.active ? "Pause" : "Resume"}</button>
                <button className="text-[var(--st-fail)] hover:underline" onClick={async () => {
                  if (!window.confirm(`Withdraw ${m.alias}? Their photo and every try-on of them will be deleted.`)) return;
                  try { await api(`/api/panel/${m.id}`, { method: "DELETE" }); toast.success("Deleted"); router.refresh(); } catch (e) { toast.error(errMsg(e)); }
                }}>Withdraw</button>
              </div>
            )}
          </li>
        ))}
        {panel.length === 0 && <li className="col-span-full border border-dashed border-[var(--rule)] p-10 text-center text-[var(--muted)]">No panel members yet.</li>}
      </ul>

      {isAdmin && (adding ? <AddMember onDone={() => { setAdding(false); router.refresh(); }} onCancel={() => setAdding(false)} />
        : <Button className="mt-10" variant="secondary" onClick={() => setAdding(true)}>Add a consenting member</Button>)}
    </>
  );
}

function AddMember({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [mst, setMst] = useState(5);
  const [gates, setGates] = useState<GateResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="mt-10 max-w-3xl border border-[var(--rule)] bg-[var(--surface)] p-6" onSubmit={async (e) => {
      e.preventDefault();
      if (!file) return setError("Choose a photo.");
      setBusy(true); setError(null);
      try {
        const up = await prepareUpload(file, 2048);
        const a = await analyzePerson(up.blob);
        setGates(a.gates);
        if (a.gates.some((g) => !g.pass && (g.id === "one_person" || g.id === "full_body"))) throw new Error("This photo doesn't pass the quality checks below.");
        const f = new FormData(e.currentTarget);
        f.set("photo", up.blob, "member.jpg");
        f.set("mst", String(mst));
        const { member } = await api<{ member: { id: string } }>("/api/panel", { method: "POST", body: f });
        await api(`/api/panel/${member.id}/baseline`, { method: "POST", json: { baseline: a.baseline } });
        toast.success("Member added and measured");
        onDone();
      } catch (err) { setError(err instanceof Error ? err.message : errMsg(err)); setBusy(false); }
    }}>
      <h2 className="font-display text-xl">Add a consenting panel member</h2>
      <p className="mt-1 text-[13px] text-[var(--muted)]">Use only photos of adults who signed the panel consent form. Full body, front facing, plain background.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Field label="Photo"><input type="file" accept="image/*" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:rounded-[2px] file:border file:border-[var(--rule)] file:bg-transparent file:px-3 file:py-2 file:text-[var(--fg)]" /></Field>
        <Field label="Alias" hint="Never a real name, e.g. “Panel C”."><input name="alias" required maxLength={24} className={inputClass} /></Field>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">Monk Skin Tone — as chosen by the member</legend>
          <div className="mt-2 flex gap-1.5" role="radiogroup">
            {MST.map((c, i) => (
              <button key={c} type="button" role="radio" aria-checked={mst === i + 1} aria-label={`MST ${i + 1}`} onClick={() => setMst(i + 1)}
                className={`h-9 w-9 rounded-full transition-transform ${mst === i + 1 ? "scale-110 ring-2 ring-gold ring-offset-2 ring-offset-[var(--surface)]" : "ring-1 ring-[var(--rule)]"}`} style={{ background: c }} />
            ))}
          </div>
        </fieldset>
        <Field label="Body, in their words" hint="e.g. “tall, broad shoulders”."><input name="bodyDescriptor" required maxLength={80} className={inputClass} /></Field>
        <Field label="Consent form reference"><input name="consentRef" required maxLength={80} className={inputClass} placeholder="KC-2026-004" /></Field>
        <Field label="Consent signed on"><input name="consentSignedAt" type="date" required className={inputClass} /></Field>
        <div className="space-y-2 self-end text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" name="adultConfirmed" value="true" required className="mt-1 accent-[var(--color-gold)]" />I confirm this person is an adult and signed the consent form.</label>
          <label className="flex items-start gap-2"><input type="checkbox" name="isReference" value="true" className="mt-1 accent-[var(--color-gold)]" />Use as the reference body for title tuning.</label>
        </div>
      </div>
      {gates && <div className="mt-5"><Gates gates={gates} /></div>}
      {error && <p role="alert" className="mt-4 text-sm text-[var(--st-fail)]">{error}</p>}
      <div className="mt-6 flex gap-2">
        <Button variant="primary" loading={busy}>Add and measure</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
