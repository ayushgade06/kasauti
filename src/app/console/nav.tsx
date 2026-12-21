"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";

const LINKS = [
  ["/console", "Catalogue"], ["/console/panel", "Panel"], ["/console/ledger", "Ledger"], ["/report", "Report"], ["/store", "Store"],
] as const;

export function ConsoleNav() {
  const path = usePathname();
  return (
    <nav aria-label="Console" className="flex gap-1 overflow-x-auto text-[13px]">
      {LINKS.map(([href, label]) => {
        const active = href === "/console" ? path === "/console" || path.startsWith("/console/products") : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("relative px-3 py-2 text-[var(--muted)] transition-colors hover:text-[var(--fg)]", active && "text-[var(--fg)] after:absolute after:inset-x-3 after:-bottom-[11px] after:h-[2px] after:bg-gold")}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

type Health = { clothsyCredits: number | null; creditReserve: number; mode: { clothsy: string; vlm: string }; aiSpend: { spentUsd: number; budgetUsd: number } | null };

export function CreditsMeter() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => { api<Health>("/api/health").then(setH).catch(() => {}); }, []);
  if (!h) return <span className="tabular opacity-50">credits …</span>;
  return (
    <span className="flex items-center gap-3">
      {h.mode.clothsy === "mock" && <span className="border border-amber/60 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber" title="Development mode: the try-on engine is simulated">Mock engine</span>}
      <span title={`${h.creditReserve} credits are reserved for judges`}>
        Clothsy credits <strong className="tabular font-semibold text-[var(--fg)]">{h.clothsyCredits ?? "—"}</strong>
      </span>
      {h.aiSpend && <span title="Claude verification spend against the hard budget">AI <strong className="tabular font-semibold text-[var(--fg)]">${h.aiSpend.spentUsd.toFixed(2)}</strong>/{h.aiSpend.budgetUsd.toFixed(2)}</span>}
    </span>
  );
}

export function SignOut({ kind }: { kind: "admin" | "judge" }) {
  const router = useRouter();
  return (
    <button className="underline-offset-4 hover:text-[var(--fg)] hover:underline" onClick={async () => {
      if (kind === "admin") await api("/api/admin/login", { method: "DELETE" });
      else await api("/api/session", { method: "DELETE" });
      router.refresh();
    }}>Sign out</button>
  );
}
