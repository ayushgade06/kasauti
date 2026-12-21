"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/client";
import { SealChip } from "@/components/kasauti/seal";

const STATUS: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "var(--st-unknown)" },
  ready: { label: "Ready to assay", color: "var(--fg)" },
  assaying: { label: "Assaying…", color: "var(--st-warn)" },
  certified: { label: "Certified", color: "var(--st-pass)" },
  not_ready: { label: "Not ready", color: "var(--st-fail)" },
  unsupported: { label: "Unsupported", color: "var(--st-unknown)" },
};

export function StatusChip({ status }: { status: string }) {
  if (status === "certified") return <SealChip text="Certified" />;
  const s = STATUS[status] ?? STATUS.draft;
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: s.color }}>
      <span className="h-1.5 w-1.5 rotate-45" style={{ background: s.color }} aria-hidden />
      {s.label}
    </span>
  );
}

export function StoreToggle({ id, enabled, certified }: { id: string; enabled: boolean; certified: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);
  return (
    <button
      role="switch" aria-checked={on} disabled={!certified || busy}
      title={certified ? (on ? "Shoppers can try this on" : "Hidden from try-on") : "Only certified pieces can offer try-on"}
      aria-label="Show try-on in store"
      onClick={async () => {
        setBusy(true);
        try { await api(`/api/products/${id}`, { method: "PATCH", json: { storeEnabled: !on } }); setOn(!on); router.refresh(); }
        catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
      }}
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--rule)] transition-colors disabled:cursor-not-allowed disabled:opacity-40 aria-checked:border-gold aria-checked:bg-gold/90"
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-[var(--fg)] shadow transition-transform ${on ? "translate-x-6 !bg-ink" : "translate-x-1"}`} />
    </button>
  );
}
