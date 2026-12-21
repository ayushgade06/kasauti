"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { api, errMsg } from "@/lib/client";
import { composeTitle } from "@/lib/kasauti/title";
import { API_CATEGORIES, CLOSURES, FITS, GARMENT_TYPES, LENGTHS, SLEEVES, type GarmentCard } from "@/lib/kasauti/types";
import type { ProductView } from "@/lib/kasauti/queries";

const BLANK: GarmentCard = {
  garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"], primary_colours: [{ name: "", approx_hex: "#7a1f2b" }],
  fabric_guess: "", length: "floor", sleeve: "elbow", neckline: "round", closure: "hooks", fit: "flared", key_details: [], notes: "",
};
const human = (s: string) => s.replace(/_/g, " ");

function Select<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <label className="block">
      <span className="text-[12px] text-[var(--muted)]">{label}</span>
      <select disabled={disabled} value={value} onChange={(e) => onChange(e.target.value as T)} className={inputClass + " mt-1 h-10 capitalize"}>
        {options.map((o) => <option key={o} value={o}>{human(o)}</option>)}
      </select>
    </label>
  );
}

/**
 * The Garment Card: the product truth the Kasauti Check compares against. Filled by the brand (decision: manual cards,
 * no Claude spend on extraction). Confirming it locks the definition of "faithful" for the assay.
 */
export function CardEditor({ product, onSaved }: { product: ProductView; onSaved: () => void }) {
  const [card, setCard] = useState<GarmentCard>(product.card ?? BLANK);
  const [busy, setBusy] = useState(false);
  const locked = product.status === "assaying";
  const set = <K extends keyof GarmentCard>(k: K, v: GarmentCard[K]) => setCard((c) => ({ ...c, [k]: v }));
  const preview = card.primary_colours[0]?.name ? composeTitle(card) : null;

  const save = async (confirm: boolean) => {
    setBusy(true);
    try {
      await api(`/api/products/${product.id}`, { method: "PATCH", json: { card, cardConfirmed: confirm } });
      toast.success(confirm ? "Garment Card confirmed" : "Saved");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="card-h" className="border border-[var(--rule)] bg-[var(--surface)] p-5">
      <div className="flex items-baseline justify-between">
        <h2 id="card-h" className="font-display text-xl">Garment Card</h2>
        <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">{product.cardConfirmed ? "Confirmed" : "Draft"}</span>
      </div>
      <p className="mt-1 text-[12px] text-[var(--muted)]">What a faithful try-on must show. Changing it after certification sends the piece back for a new assay.</p>

      <fieldset disabled={locked || busy} className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4">
        <Select label="Garment type" value={card.garment_type} options={GARMENT_TYPES} onChange={(v) => set("garment_type", v)} />
        <Select label="Try-on category" value={card.api_category} options={API_CATEGORIES} onChange={(v) => set("api_category", v)} />
        <label className="block">
          <span className="text-[12px] text-[var(--muted)]">Main colour</span>
          <span className="mt-1 flex gap-2">
            <input type="color" aria-label="Colour swatch" value={card.primary_colours[0]?.approx_hex ?? "#000000"}
              onChange={(e) => set("primary_colours", [{ name: card.primary_colours[0]?.name ?? "", approx_hex: e.target.value }, ...card.primary_colours.slice(1)])}
              className="h-10 w-10 shrink-0 cursor-pointer rounded-[2px] border border-[var(--rule)] bg-transparent" />
            <input className={inputClass + " h-10"} placeholder="maroon" value={card.primary_colours[0]?.name ?? ""}
              onChange={(e) => set("primary_colours", [{ name: e.target.value, approx_hex: card.primary_colours[0]?.approx_hex ?? "#000000" }, ...card.primary_colours.slice(1)])} required />
          </span>
        </label>
        <label className="block">
          <span className="text-[12px] text-[var(--muted)]">Fabric</span>
          <input className={inputClass + " mt-1 h-10"} placeholder="silk, georgette…" value={card.fabric_guess} onChange={(e) => set("fabric_guess", e.target.value)} />
        </label>
        <Select label="Length" value={card.length} options={LENGTHS} onChange={(v) => set("length", v)} />
        <Select label="Sleeve" value={card.sleeve} options={SLEEVES} onChange={(v) => set("sleeve", v)} />
        <Select label="Closure" value={card.closure} options={CLOSURES} onChange={(v) => set("closure", v)} />
        <Select label="Fit" value={card.fit} options={FITS} onChange={(v) => set("fit", v)} />
        <label className="col-span-2 block">
          <span className="text-[12px] text-[var(--muted)]">Pieces in the set (comma separated)</span>
          <input className={inputClass + " mt-1 h-10"} value={card.components.join(", ")}
            onChange={(e) => set("components", e.target.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 4))} />
        </label>
        <div className="col-span-2">
          <span className="text-[12px] text-[var(--muted)]">Key details that must survive the try-on</span>
          <ul className="mt-1 space-y-2">
            {card.key_details.map((d, i) => (
              <li key={i} className="flex gap-2">
                <input aria-label="Detail" className={inputClass + " h-10"} placeholder="zari embroidery" value={d.name}
                  onChange={(e) => set("key_details", card.key_details.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input aria-label="Where" className={inputClass + " h-10 max-w-[140px]"} placeholder="on blouse" value={d.location}
                  onChange={(e) => set("key_details", card.key_details.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)))} />
                <button type="button" aria-label="Remove detail" onClick={() => set("key_details", card.key_details.filter((_, j) => j !== i))} className="px-2 text-[var(--muted)] hover:text-[var(--fg)]"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {card.key_details.length < 3 && (
            <button type="button" onClick={() => set("key_details", [...card.key_details, { name: "", location: "" }])} className="mt-2 inline-flex items-center gap-1 text-[12px] text-gold hover:underline">
              <Plus className="h-3.5 w-3.5" aria-hidden />Add a detail
            </button>
          )}
        </div>
      </fieldset>

      {preview && (
        <div className="mt-5 border-t border-[var(--rule)] pt-4">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Structured title (variant B)</p>
          <p className="mt-1 text-[13px] leading-relaxed">{preview}</p>
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <Button variant="primary" size="sm" loading={busy} disabled={locked} onClick={() => save(true)}>Confirm card</Button>
        <Button variant="secondary" size="sm" disabled={locked || busy} onClick={() => save(false)}>Save draft</Button>
      </div>
    </section>
  );
}
