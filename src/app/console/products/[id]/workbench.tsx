"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AssayView } from "@/components/kasauti/assay-view";
import { api, errMsg } from "@/lib/client";
import { analyzeProduct } from "@/lib/vision/analyze";
import type { PanelView, ProductView } from "@/lib/kasauti/queries";
import { StatusChip } from "../../status";
import { CardEditor } from "./card-editor";

export function Workbench({ product, assayId, panel }: { product: ProductView; assayId: string | null; panel: PanelView[] }) {
  const router = useRouter();
  const [paletteState, setPaletteState] = useState<"ok" | "measuring" | "error">(product.hasPalette ? "ok" : "measuring");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => router.refresh(), [router]);

  // The product palette is measured on-device once (k-means in CIELAB over garment pixels).
  useEffect(() => {
    if (product.hasPalette) return;
    analyzeProduct(product.imageUrl)
      .then((palette) => api(`/api/products/${product.id}/palette`, { method: "POST", json: { palette } }))
      .then(() => { setPaletteState("ok"); refresh(); })
      .catch(() => setPaletteState("error"));
  }, [product.hasPalette, product.id, product.imageUrl, refresh]);

  const ready = panel.filter((m) => m.hasBaseline);
  const blockers = [
    !product.cardConfirmed && "Confirm the Garment Card",
    paletteState !== "ok" && (paletteState === "measuring" ? "Measuring the product colours…" : "Couldn't measure the product colours — reload"),
    ready.length < 3 && `Add at least 3 panel members with a measured baseline (${ready.length} now)`,
  ].filter(Boolean) as string[];
  const canRun = blockers.length === 0 && product.status !== "assaying";
  const renders = 2 + Math.max(0, ready.length - 1);

  return (
    <div className="grid gap-10 px-6 py-10 lg:grid-cols-[380px_1fr] lg:px-10">
      <aside className="space-y-6">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Assay</p>
          <h1 className="mt-2 font-display text-3xl font-medium leading-tight tracking-tight">{product.name}</h1>
          <p className="mt-1 text-[13px] text-[var(--muted)]">“{product.brandTitle}”</p>
          <div className="mt-3"><StatusChip status={product.status} /></div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.imageUrl} alt={`Product photo: ${product.name}`} className="w-full rounded-[2px] border border-[var(--rule)]" />
        <CardEditor product={product} onSaved={refresh} />
      </aside>

      <section className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--rule)] pb-6">
          <div>
            <h2 className="font-display text-2xl">The Kasauti Check, on {ready.length} bodies</h2>
            <p className="mt-1 max-w-xl text-[13px] text-[var(--muted)]">
              Two titles race on the reference body; the winner is tried on everyone else. Every result is checked for colour, length, details, skin tone, body shape, identity and cultural markers.
            </p>
          </div>
          <div className="text-right">
            <Button variant="primary" disabled={!canRun} loading={busy} onClick={async () => {
              setBusy(true);
              try {
                await api(`/api/products/${product.id}/assay`, { method: "POST", json: {} });
                toast.success("Assay started");
                refresh();
              } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
            }}>
              {assayId ? "Run a new assay" : "Run the assay"}
            </Button>
            <p className="tabular mt-1.5 text-[11px] text-[var(--muted)]">Uses up to {renders + 1} try-on credits</p>
          </div>
        </div>
        {blockers.length > 0 && (
          <ul className="mt-4 space-y-1 text-[13px] text-[var(--st-warn)]">
            {blockers.map((b) => <li key={b}>! {b}</li>)}
          </ul>
        )}
        <div className="mt-8">
          {assayId ? <AssayView key={assayId} assayId={assayId} autoCheck onDone={refresh} />
            : <p className="py-16 text-center text-[var(--muted)]">No assay yet.</p>}
        </div>
      </section>
    </div>
  );
}
