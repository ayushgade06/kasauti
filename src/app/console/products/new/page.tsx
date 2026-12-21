"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/client";
import { prepareUpload } from "@/lib/vision/analyze";
import { OCCASIONS } from "@/lib/kasauti/types";
import { Field, inputClass } from "@/components/ui/field";

export default function NewProduct() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [occ, setOcc] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 lg:px-10">
      <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">New piece</p>
      <h1 className="mt-2 font-display text-4xl font-medium tracking-tight">Add a product</h1>
      <p className="mt-2 max-w-xl text-[var(--muted)]">A clean front-facing photo works best: the whole garment visible, on a model, mannequin or flat lay, plain background.</p>

      <form className="mt-10 grid gap-10 md:grid-cols-[280px_1fr]" onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return setError("Choose a product photo.");
        setBusy(true); setError(null);
        try {
          const f = new FormData(e.currentTarget);
          const up = await prepareUpload(file, 2048);
          f.set("image", up.blob, "product.jpg");
          f.set("occasionTags", occ.join(","));
          const { product } = await api<{ product: { id: string } }>("/api/products", { method: "POST", body: f });
          router.push(`/console/products/${product.id}`);
        } catch (err) { setError(errMsg(err)); setBusy(false); }
      }}>
        <label className="group relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden border border-dashed border-[var(--rule)] bg-[var(--surface)] text-center transition-colors hover:border-gold/60 focus-within:border-gold">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Selected product photo" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              <ImagePlus className="h-6 w-6 text-gold" aria-hidden />
              <span className="text-sm font-medium">Product photo</span>
              <span className="px-6 text-[12px] text-[var(--muted)]">JPEG, PNG or WebP · at least 512 px · under 4 MB after resizing</span>
            </>
          )}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setPreview(f ? URL.createObjectURL(f) : null);
          }} />
        </label>

        <div className="space-y-6">
          <Field label="Product name" hint="Shown in the store.">
            <input name="name" required minLength={2} maxLength={80} className={inputClass} placeholder="Maroon zari lehenga set" />
          </Field>
          <Field label="Brand title" hint="Your current catalogue title, as written. The Title Tuner tests it against a structured version.">
            <input name="brandTitle" required minLength={2} maxLength={120} className={inputClass} placeholder="Royal Maroon Bridal Lehenga" />
          </Field>
          <Field label="Price (₹)" hint="Optional.">
            <input name="priceInr" type="number" min={0} step={1} inputMode="numeric" className={inputClass + " max-w-[200px]"} />
          </Field>
          <fieldset>
            <legend className="text-sm font-medium">Occasions</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {OCCASIONS.map((o) => {
                const on = occ.includes(o);
                return (
                  <button key={o} type="button" aria-pressed={on} onClick={() => setOcc(on ? occ.filter((x) => x !== o) : [...occ, o])}
                    className={`h-9 rounded-[2px] border px-3 text-[13px] capitalize transition-colors ${on ? "border-gold bg-gold/10 text-gold" : "border-[var(--rule)] text-[var(--muted)] hover:text-[var(--fg)]"}`}>
                    {o}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-[var(--st-fail)]">{error}</p>}
          <div className="flex gap-3 pt-2">
            <Button variant="primary" loading={busy}>Save and describe the garment</Button>
            <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
          </div>
        </div>
      </form>
    </div>
  );
}

