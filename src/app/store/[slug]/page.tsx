import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { getProduct, productView, recordedSample } from "@/lib/kasauti/queries";
import { SealChip } from "@/components/kasauti/seal";
import { TryOn } from "./try-on";

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

async function Product({ params }: { params: PageProps<"/store/[slug]">["params"] }) {
  await connection();
  const row = await getProduct((await params).slug);
  if (!row || row.status === "draft") notFound();
  const p = productView(row);
  const verified = p.status === "certified" && p.storeEnabled;
  const sample = verified ? await recordedSample(p.id) : null;
  return (
    <div className="grid gap-10 md:grid-cols-[1.1fr_1fr] md:gap-14">
      <div className="aspect-[3/4] overflow-hidden bg-[var(--surface-2)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
        {p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 block text-[11px] text-[var(--muted)] underline underline-offset-2">Photo: licensed from Pexels</a>}
      </div>
      <div className="md:pt-6">
        <h1 className="font-display text-4xl font-medium leading-tight tracking-tight">{p.name}</h1>
        {p.priceInr != null && <p className="tabular mt-2 text-xl">{inr(p.priceInr)}</p>}
        {p.card && (
          <p className="mt-4 text-[15px] leading-relaxed text-[var(--muted)]">{p.tunedTitle ?? p.brandTitle}</p>
        )}
        <div className="mt-8 border-t border-[var(--rule)] pt-6">
          {verified && p.card && row.palette ? (
            <>
              <SealChip text={`Try-on verified on ${p.readiness?.total ?? 0} bodies`} />
              <p className="mt-2 text-[13px] text-[var(--muted)]">
                Before we let you try this on, the AI was tested on {p.readiness?.total} panel members of different skin tones and builds. It kept the colour, length, details — and kept each person themselves.
              </p>
              <TryOn product={{ id: p.id, name: p.name, card: p.card, palette: row.palette }} sample={sample} />
            </>
          ) : (
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">Try-on unavailable</p>
              <p className="mt-2 font-display text-xl leading-snug">Try-on isn't faithful for this piece yet.</p>
              {p.readiness?.reasons[0] && <p className="mt-2 text-[var(--muted)]">In our tests: {p.readiness.reasons.slice(0, 2).join("; ").toLowerCase()}.</p>}
              <p className="mt-2 text-[var(--muted)]">We'd rather show you nothing than something untrue.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProductPage({ params }: PageProps<"/store/[slug]">) {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <Link href="/store" className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] hover:text-[var(--fg)]"><ArrowLeft className="h-3.5 w-3.5" aria-hidden />All pieces</Link>
      <div className="mt-6">
        <Suspense fallback={<div className="skeleton aspect-[3/4] w-1/2" />}>
          <Product params={params} />
        </Suspense>
      </div>
    </div>
  );
}
