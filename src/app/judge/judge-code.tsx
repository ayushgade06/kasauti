"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { api, errMsg } from "@/lib/client";

export function JudgeCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="flex max-w-lg flex-wrap items-end gap-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { await api("/api/judge/redeem", { method: "POST", json: { code } }); router.refresh(); }
      catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
    }}>
      <label className="min-w-56 flex-1">
        <span className="text-sm font-medium">Judge code</span>
        <span className="mt-0.5 block text-[12px] text-[var(--muted)]">From the submission notes. Unlocks live renders.</span>
        <input className={inputClass + " mt-2"} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required />
      </label>
      <Button variant="ink" loading={busy}>Redeem</Button>
      {error && <p role="alert" className="w-full text-sm text-[var(--st-fail)]">{error}</p>}
    </form>
  );
}
