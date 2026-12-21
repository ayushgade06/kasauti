import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { listProducts } from "@/lib/kasauti/queries";
import { OCCASIONS } from "@/lib/kasauti/types";
import { SealChip } from "@/components/kasauti/seal";

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

async function Grid({ searchParams }: { searchParams: PageProps<"/store">["searchParams"] }) {
  await connection();
  const occ = (await searchParams).occasion;
  const occasion = typeof occ === "string" && (OCCASIONS as readonly string[]).includes(occ) ? occ : undefined;
  const products = (await listProducts({ occasion })).filter((p) => p.status !== "draft");
  return (
    <>
      <nav aria-label="Occasions" className="mt-10 flex gap-6 overflow-x-auto border-b border-[var(--rule)] text-[14px]">
        {[undefined, ...OCCASIONS].map((o) => (
          <Link key={o ?? "all"} href={o ? `/store?occasion=${o}` : "/store"} aria-current={o === occasion ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 capitalize ${o === occasion ? "border-ink font-medium" : "border-transparent text-[var(--muted)] hover:text-[var(--fg)]"}`}>
            {o ?? "All"}
          </Link>
        ))}
      </nav>
      {products.length === 0 ? <p className="py-24 text-center text-[var(--muted)]">Nothing here yet.</p> : (
        <ul className="mt-10 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => {
            const verified = p.status === "certified" && p.storeEnabled;
            return (
              <li key={p.id}>
                <Link href={`/store/${p.slug}`} className="group block">
                  <div className="aspect-[3/4] overflow-hidden bg-[var(--surface-2)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                  </div>
                  <p className="mt-3 font-display text-[17px] leading-snug">{p.name}</p>
                  {p.priceInr != null && <p className="tabular mt-0.5 text-[14px]">{inr(p.priceInr)}</p>}
                  <p className="mt-2">
                    {verified ? <SealChip text={`Try-on verified on ${p.readiness?.total ?? 0} bodies`} />
                      : <span className="text-[12px] text-[var(--muted)]">Try-on unavailable</span>}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default function Store({ searchParams }: PageProps<"/store">) {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-14">
      <h1 className="max-w-2xl font-display text-5xl font-medium leading-[1.05] tracking-tight">Dressed for the five days of a wedding.</h1>
      <p className="mt-4 max-w-xl text-[var(--muted)]">
        Every try-on here has been tested first, on a panel of real, consenting people of different skin tones and builds. If the AI can't show a piece faithfully, we don't let it try.
      </p>
      <Suspense fallback={<div className="mt-10 grid grid-cols-2 gap-5 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton aspect-[3/4]" />)}</div>}>
        <Grid searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
