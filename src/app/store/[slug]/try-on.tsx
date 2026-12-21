"use client";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { Camera, Check, Loader2, X } from "lucide-react";
import { ReactCompareSlider, ReactCompareSliderImage } from "react-compare-slider";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { SealStamp } from "@/components/kasauti/seal";
import { StreakList, VerdictBadge } from "@/components/kasauti/streaks";
import { api, errMsg, useElapsed, useRenderPoll } from "@/lib/client";
import { analyzePerson, compareResult, prepareUpload, type PersonAnalysis } from "@/lib/vision/analyze";
import { GATE_LIMITS, type GateResult } from "@/lib/vision/gates";
import type { GarmentCard, Palette, Streaks, Verdict } from "@/lib/kasauti/types";
import type { RecordedSample } from "@/lib/kasauti/queries";
import { cn } from "@/lib/cn";

type Product = { id: string; name: string; card: GarmentCard; palette: Palette };
type SessionInfo = { consented: boolean; admin: boolean; quota: { left: number; label: string } | null; hasPhoto: boolean };
type Step = "consent" | "locked" | "photo" | "running" | "result" | "sample";

export function TryOn({ product, sample }: { product: Product; sample: RecordedSample | null }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("consent");
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; analysis: PersonAnalysis } | null>(null);
  const [renderId, setRenderId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    api<SessionInfo>("/api/session").then((s) => {
      setSession(s);
      setStep(!s.consented ? "consent" : s.admin || (s.quota?.left ?? 0) > 0 ? "photo" : "locked");
    });
  }, [open]);

  const live = session && (session.admin || (session.quota?.left ?? 0) > 0);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="mt-6 flex flex-wrap gap-3">
        <Dialog.Trigger asChild><Button variant="ink" size="lg">Try it on</Button></Dialog.Trigger>
        {sample && <Button variant="secondary" size="lg" onClick={() => { setOpen(true); setTimeout(() => setStep("sample"), 0); }}>See a recorded try-on</Button>}
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-[fadein_200ms]" />
        <Dialog.Content
          className="theme-paper fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[6px] p-6 shadow-2xl outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[480px] md:rounded-none"
          aria-describedby={undefined}
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="font-display text-2xl leading-tight">{step === "sample" ? "A recorded try-on" : "Try it on"}</Dialog.Title>
            <Dialog.Close className="-mr-2 -mt-1 grid h-11 w-11 place-items-center text-[var(--muted)] hover:text-[var(--fg)]" aria-label="Close"><X className="h-5 w-5" /></Dialog.Close>
          </div>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{product.name}</p>
          <div className="mt-6">
            {step === "consent" && <Consent onDone={(s) => { setSession(s); setStep(s.admin || (s.quota?.left ?? 0) > 0 ? "photo" : "locked"); }} />}
            {step === "locked" && <Locked hasSample={!!sample} onSample={() => setStep("sample")} onRedeemed={(s) => { setSession(s); setStep("photo"); }} />}
            {step === "photo" && live && (
              <PhotoStep onReady={async (p) => {
                setPhoto(p);
                const { renderId } = await api<{ renderId: string }>("/api/renders", { method: "POST", json: { productId: product.id, subject: { type: "shopper" } } });
                setRenderId(renderId);
                setStep("running");
              }} hasSample={!!sample} onSample={() => setStep("sample")} />
            )}
            {(step === "running" || step === "result") && renderId && photo && (
              <Running renderId={renderId} photo={photo} product={product} onResult={() => setStep("result")} />
            )}
            {step === "sample" && sample && <SampleResult sample={sample} />}
          </div>
          <DeleteMyData />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Consent({ onDone }: { onDone: (s: SessionInfo) => void }) {
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { await api("/api/session", { method: "POST", json: { adult: true, consent: true } }); onDone(await api<SessionInfo>("/api/session")); }
      finally { setBusy(false); }
    }}>
      <div className="space-y-3 border-l-2 border-gold-deep pl-4 text-[14px] leading-relaxed">
        <p>Your photo is sent to our try-on engine, <strong>Clothsy AI</strong>, to make the image. We don't store your photo; the try-on result is kept for 7 days so you can come back to it, then deleted.</p>
        <p>We measure a few numbers from your photo on this device (skin-tone and body-shape ratios) to check the result kept you yourself. We never guess age, ethnicity or religion.</p>
        <p>You can delete everything at any time below.</p>
      </div>
      <label className="mt-5 flex items-start gap-3 text-[14px]"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-ink)]" />I am 18 or older, and this is a photo of me.</label>
      <label className="mt-3 flex items-start gap-3 text-[14px]"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-ink)]" />I agree to my photo being processed as described.</label>
      <Button variant="ink" className="mt-6 w-full" disabled={!adult || !consent} loading={busy}>Continue</Button>
    </form>
  );
}

function Locked({ hasSample, onSample, onRedeemed }: { hasSample: boolean; onSample: () => void; onRedeemed: (s: SessionInfo) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="text-[14px] leading-relaxed">Live try-ons use real engine credits, so during the hackathon they're open to judges with a code. Everyone can watch a recorded try-on.</p>
      {hasSample && <Button variant="ink" className="mt-5 w-full" onClick={onSample}>See a recorded try-on</Button>}
      <form className="mt-6 flex gap-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        try { await api("/api/judge/redeem", { method: "POST", json: { code } }); onRedeemed(await api<SessionInfo>("/api/session")); }
        catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
      }}>
        <label className="flex-1"><span className="sr-only">Judge code</span><input className={inputClass} placeholder="Judge code" value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <Button variant="secondary" loading={busy}>Redeem</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--st-fail)]">{error}</p>}
    </div>
  );
}

function PhotoStep({ onReady, hasSample, onSample }: { onReady: (p: { blob: Blob; url: string; analysis: PersonAnalysis }) => Promise<void>; hasSample: boolean; onSample: () => void }) {
  const [state, setState] = useState<"idle" | "analysing" | "uploading">("idle");
  const [gates, setGates] = useState<GateResult[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ blob: Blob; url: string; analysis: PersonAnalysis } | null>(null);
  const allPass = gates?.every((g) => g.pass);

  return (
    <div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]" aria-label="Photo checklist">
        {(gates ?? GATE_CHECKLIST).map((g) => (
          <li key={g.id} className={cn("flex items-start gap-2", gates && (g.pass ? "text-[var(--st-pass)]" : "text-[var(--st-fail)]"))}>
            <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border", gates ? (g.pass ? "border-gold-deep bg-gold text-ink" : "border-[var(--st-fail)]") : "border-[var(--rule)]")}>
              {gates && (g.pass ? <Check className="h-3 w-3" aria-hidden /> : <X className="h-3 w-3" aria-hidden />)}
            </span>
            <span>{g.label}{gates && !g.pass && <span className="block text-[12px] text-[var(--muted)]">{g.fix}</span>}</span>
          </li>
        ))}
      </ul>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Your photo" className="mx-auto mt-5 max-h-64 rounded-[2px]" />
      )}
      <label className={cn("mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] text-[15px] font-medium transition-colors", allPass ? "border border-[var(--rule)]" : "bg-ink text-paper hover:bg-[#2c2a27]")}>
        {state === "analysing" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
        {state === "analysing" ? "Checking your photo…" : preview ? "Use a different photo" : "Take or choose a full-length photo"}
        <input type="file" accept="image/*" capture="user" className="sr-only" disabled={state !== "idle"} onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setError(null); setState("analysing");
          try {
            const up = await prepareUpload(f);
            const analysis = await analyzePerson(up.blob);
            const url = URL.createObjectURL(up.blob);
            setPreview(url); setGates(analysis.gates);
            pending.current = { blob: up.blob, url, analysis };
          } catch { setError("We couldn't read that photo. Try a JPEG or PNG."); }
          finally { setState("idle"); }
        }} />
      </label>
      {allPass && (
        <Button variant="ink" size="lg" className="mt-3 w-full" loading={state === "uploading"} onClick={async () => {
          const p = pending.current!;
          setState("uploading"); setError(null);
          try {
            const f = new FormData();
            f.set("photo", p.blob, "me.jpg");
            f.set("baseline", JSON.stringify(p.analysis.baseline));
            await api("/api/shopper/photo", { method: "POST", body: f });
            await onReady(p);
          } catch (err) { setError(errMsg(err)); setState("idle"); }
        }}>Try it on</Button>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[var(--st-fail)]">{error}</p>}
      {hasSample && <button className="mt-5 w-full text-center text-[13px] text-[var(--muted)] underline-offset-4 hover:underline" onClick={onSample}>Or watch a recorded try-on</button>}
    </div>
  );
}

const GATE_CHECKLIST: GateResult[] = [
  { id: "one_person", pass: false, label: "Just you in the frame", fix: "" },
  { id: "full_body", pass: false, label: "Head to ankles visible", fix: "" },
  { id: "framing", pass: false, label: `You fill most of the height`, fix: "" },
  { id: "front_facing", pass: false, label: "Facing the camera", fix: "" },
  { id: "sharpness", pass: false, label: "Sharp, not blurry", fix: "" },
  { id: "exposure", pass: false, label: "Even light", fix: "" },
  { id: "size", pass: false, label: `At least ${GATE_LIMITS.minLongEdge} px`, fix: "" },
];

function Running({ renderId, photo, product, onResult }: { renderId: string; photo: { blob: Blob; url: string; analysis: PersonAnalysis }; product: Product; onResult: () => void }) {
  const view = useRenderPoll(renderId);
  const [check, setCheck] = useState<{ streaks: Streaks; verdict: Verdict; summary: string | null } | null>(null);
  const [checkStage, setCheckStage] = useState<"idle" | "measuring" | "verifying" | "error">("idle");
  const started = useRef(false);
  const elapsed = useElapsed(view?.timings.startedAt ?? view?.timings.createdAt, view?.timings.completedAt);

  useEffect(() => {
    if (view?.status !== "success" || !view.resultUrl || started.current) return;
    started.current = true;
    (async () => {
      try {
        setCheckStage("measuring");
        const cv = await compareResult(view.resultUrl!, photo.analysis.baseline, product.palette, product.card);
        setCheckStage("verifying");
        const f = new FormData();
        f.set("cv", JSON.stringify(cv));
        f.set("photo", photo.blob, "me.jpg");
        setCheck(await api(`/api/renders/${renderId}/check`, { method: "POST", body: f }));
        setCheckStage("idle");
        onResult();
      } catch { setCheckStage("error"); onResult(); }
    })();
  }, [view, photo, product, renderId, onResult]);

  if (view?.status === "failed" || view?.status === "error")
    return <p role="alert" className="text-[var(--st-fail)]">{view.error?.message ?? "The try-on didn't work."} Try a different photo, or watch the recorded try-on.</p>;

  if (view?.status !== "success" || !view.resultUrl) {
    const stages = [
      ["queued", "In line"], ["pending", `Dressing${elapsed != null && view?.status !== "queued" ? ` · ${elapsed.toFixed(1)} s` : ""}`],
      ["check", "Checking colour & length"], ["you", "Checking it's still you"],
    ] as const;
    const at = !view || view.status === "queued" || view.status === "starting" ? 0 : 1;
    return (
      <ol className="space-y-3" aria-live="polite">
        {stages.map(([k, label], i) => (
          <li key={k} className={cn("flex items-center gap-3 text-[15px]", i > at && "text-[var(--muted)]")}>
            <span className={cn("h-2 w-2 rotate-45", i < at ? "bg-gold-deep" : i === at ? "animate-pulse bg-amber" : "bg-[var(--rule)]")} aria-hidden />
            <span className="tabular">{label}</span>
          </li>
        ))}
        <li className="pt-2 text-[12px] text-[var(--muted)]">Usually 15–30 seconds. Times shown are real.</li>
      </ol>
    );
  }

  return (
    <div className="space-y-5">
      <figure>
        <div className="relative overflow-hidden rounded-[2px]">
          <ReactCompareSlider
            itemOne={<ReactCompareSliderImage src={photo.url} alt="Your photo" />}
            itemTwo={<ReactCompareSliderImage src={view.resultUrl} alt={`You wearing ${product.name}, AI-generated try-on`} />}
            defaultPosition={30}
          />
          {check?.verdict === "khara" && <SealStamp size={88} className="absolute bottom-2 right-2" />}
        </div>
        <figcaption className="mt-2 flex justify-between text-[12px] text-[var(--muted)]">
          <span>AI-generated try-on · drag to compare</span>
          {view.timings.renderMs != null && <span className="tabular">dressed in {(view.timings.renderMs / 1000).toFixed(1)} s</span>}
        </figcaption>
      </figure>
      {check ? (
        <>
          <VerdictBadge verdict={check.verdict} />
          {check.summary && <p className="text-[14px] leading-relaxed">{check.summary}</p>}
          <StreakList streaks={check.streaks} />
        </>
      ) : (
        <p className="text-[13px] text-[var(--muted)]" aria-live="polite">
          {checkStage === "measuring" ? "Checking colour & length…" : checkStage === "verifying" ? "Checking it's still you…" : checkStage === "error" ? "We couldn't finish the check, so we can't vouch for this result." : ""}
        </p>
      )}
    </div>
  );
}

function SampleResult({ sample }: { sample: RecordedSample }) {
  return (
    <div className="space-y-5">
      <figure>
        <div className="relative overflow-hidden rounded-[2px]">
          <ReactCompareSlider
            itemOne={<ReactCompareSliderImage src={sample.personUrl} alt={`${sample.alias}, panel member`} />}
            itemTwo={<ReactCompareSliderImage src={sample.resultUrl} alt={`${sample.alias} wearing the piece, AI-generated try-on`} />}
            defaultPosition={30}
          />
          <span className="absolute left-0 top-3 bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">Recorded</span>
          {sample.verdict === "khara" && <SealStamp size={88} className="absolute bottom-2 right-2" date={sample.recordedAt ?? undefined} />}
        </div>
        <figcaption className="mt-2 text-[12px] text-[var(--muted)]">
          {sample.alias}, a consenting panel member · AI-generated try-on, recorded{sample.recordedAt ? ` ${new Date(sample.recordedAt).toLocaleDateString("en-IN")}` : ""}{sample.renderMs ? ` · dressed in ${(sample.renderMs / 1000).toFixed(1)} s` : ""}
        </figcaption>
      </figure>
      <VerdictBadge verdict={sample.verdict} />
      {sample.summary && <p className="text-[14px] leading-relaxed">{sample.summary}</p>}
      <StreakList streaks={sample.streaks} />
    </div>
  );
}

function DeleteMyData() {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-10 border-t border-[var(--rule)] pt-4 text-[12px] text-[var(--muted)]">
      {done ? "Deleted. Your try-ons, their images and our session with you are gone." : (
        <button className="underline-offset-4 hover:text-[var(--fg)] hover:underline" onClick={async () => { await api("/api/session", { method: "DELETE" }); setDone(true); }}>
          Delete my data
        </button>
      )}
    </div>
  );
}
