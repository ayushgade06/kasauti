import { connection } from "next/server";
import Link from "next/link";
import { ledger } from "@/lib/kasauti/queries";
import { StreakGlyph, VerdictBadge } from "@/components/kasauti/streaks";
import type { Streaks, Verdict } from "@/lib/kasauti/types";
import { MstChip } from "../panel/panel-manager";
import { StatusChip } from "../status";

export const metadata = { title: "Ledger" };

export default async function Ledger() {
  await connection();
  const { products, panel, cells } = await ledger();
  const active = panel.filter((m) => m.active);
  return (
    <div className="px-6 py-10 lg:px-10">
      <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Ledger</p>
      <h1 className="mt-2 font-display text-4xl font-medium tracking-tight">Every piece, on every body</h1>
      <p className="mt-2 max-w-2xl text-[var(--muted)]">Latest assay per product. Each cell is one real try-on and its seven-test check.</p>
      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <caption className="sr-only">Products by panel member, with the Kasauti verdict for each try-on</caption>
          <thead>
            <tr className="border-b border-[var(--rule)]">
              <th scope="col" className="sticky left-0 bg-[var(--bg)] py-3 pr-6 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Piece</th>
              {active.map((m) => (
                <th key={m.id} scope="col" className="px-3 py-3 align-bottom font-medium">
                  <span className="block">{m.alias}</span>
                  <MstChip mst={m.mst} selfReported={m.mstSelfReported} />
                </th>
              ))}
              <th scope="col" className="px-3 py-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-[var(--rule)]">
                <th scope="row" className="sticky left-0 bg-[var(--bg)] py-3 pr-6 font-normal">
                  <Link href={`/console/products/${p.id}`} className="flex items-center gap-3 hover:text-gold">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.imageUrl} alt="" className="h-12 w-9 rounded-[2px] object-cover" />
                    <span className="max-w-[180px] font-medium leading-snug">{p.name}</span>
                  </Link>
                </th>
                {active.map((m) => {
                  const c = cells[p.id]?.[m.id];
                  return (
                    <td key={m.id} className="px-3 py-3 align-middle">
                      {c?.resultUrl ? (
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={c.resultUrl} alt={`${m.alias} wearing ${p.name}, AI-generated try-on`} className="h-12 w-9 rounded-[2px] object-cover" />
                          <span className="space-y-1">
                            <StreakGlyph streaks={(c.streaks as Streaks) ?? null} size={12} animate={false} />
                            {c.verdict && <VerdictBadge verdict={c.verdict as Verdict} className="!text-[9px]" />}
                          </span>
                        </div>
                      ) : <span className="text-[12px] text-[var(--muted)]">{c ? c.status : "—"}</span>}
                    </td>
                  );
                })}
                <td className="px-3 py-3"><StatusChip status={p.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
