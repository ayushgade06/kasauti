import { connection } from "next/server";
import Link from "next/link";
import { Plus } from "lucide-react";
import { listProducts } from "@/lib/kasauti/queries";
import { ButtonLink } from "@/components/ui/button";
import { StatusChip, StoreToggle } from "./status";

export const metadata = { title: "Catalogue" };

export default async function Catalogue() {
  await connection();
  const products = await listProducts();
  return (
    <div className="px-6 py-10 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Catalogue</p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight">What's ready for try-on</h1>
          <p className="mt-2 max-w-xl text-[var(--muted)]">Each piece is assayed on the reference panel before shoppers can try it on. Only certified pieces can go live.</p>
        </div>
        <ButtonLink href="/console/products/new" variant="primary"><Plus className="h-4 w-4" aria-hidden />Add a product</ButtonLink>
      </div>

      {products.length === 0 ? (
        <div className="mt-12 border border-dashed border-[var(--rule)] px-8 py-16 text-center">
          <p className="font-display text-2xl">The ledger is empty.</p>
          <p className="mt-2 text-[var(--muted)]">Add a product photo, confirm its Garment Card, and run the first assay.</p>
        </div>
      ) : (
        <table className="mt-10 w-full border-collapse text-left text-sm">
          <caption className="sr-only">Products and their try-on readiness</caption>
          <thead>
            <tr className="border-b border-[var(--rule)] text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
              <th scope="col" className="py-3 pr-4 font-medium">Piece</th>
              <th scope="col" className="hidden py-3 pr-4 font-medium md:table-cell">Type</th>
              <th scope="col" className="py-3 pr-4 font-medium">Readiness</th>
              <th scope="col" className="py-3 pr-4 font-medium">Status</th>
              <th scope="col" className="py-3 font-medium">In store</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-[var(--rule)] align-middle transition-colors hover:bg-white/[0.02]">
                <td className="py-3 pr-4">
                  <Link href={`/console/products/${p.id}`} className="flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.imageUrl} alt="" className="h-16 w-12 rounded-[2px] border border-[var(--rule)] object-cover" />
                    <span>
                      <span className="block font-medium hover:text-gold">{p.name}</span>
                      <span className="mt-0.5 block max-w-md truncate text-[12px] text-[var(--muted)]">{p.tunedTitle ?? p.brandTitle}</span>
                    </span>
                  </Link>
                </td>
                <td className="hidden py-3 pr-4 text-[var(--muted)] md:table-cell">{p.card?.garment_type.replace(/_/g, " ") ?? "—"}</td>
                <td className="tabular py-3 pr-4">
                  {p.readiness ? (
                    <span title={p.readiness.reasons.join("; ") || undefined}>
                      <strong className="font-semibold">{p.readiness.khara}</strong>
                      <span className="text-[var(--muted)]"> / {p.readiness.total} Khara</span>
                      {p.readiness.reasons[0] && <span className="mt-0.5 block max-w-xs truncate text-[12px] text-[var(--muted)]">{p.readiness.reasons[0]}</span>}
                    </span>
                  ) : <span className="text-[var(--muted)]">Not assayed</span>}
                </td>
                <td className="py-3 pr-4"><StatusChip status={p.status} /></td>
                <td className="py-3"><StoreToggle id={p.id} enabled={p.storeEnabled} certified={p.status === "certified"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
