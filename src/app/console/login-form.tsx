"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/client";
import { inputClass } from "@/components/ui/field";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"judge" | "admin">("judge");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="mt-8 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setError(null);
      try {
        if (mode === "admin") await api("/api/admin/login", { method: "POST", json: { token: value } });
        else await api("/api/judge/redeem", { method: "POST", json: { code: value } });
        router.refresh();
      } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
    }}>
      <div role="tablist" className="flex gap-4 text-[13px]">
        {(["judge", "admin"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={mode === m ? "border-b-2 border-gold pb-1 font-semibold" : "pb-1 text-[var(--muted)] hover:text-[var(--fg)]"}>
            {m === "judge" ? "Judge code" : "Admin token"}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">{mode === "judge" ? "Judge code" : "Admin token"}</span>
        <input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" spellCheck={false}
          type={mode === "admin" ? "password" : "text"} placeholder={mode === "judge" ? "e.g. KHARA-7Q2M" : "Admin token"} required />
      </label>
      {error && <p role="alert" className="text-sm text-[var(--st-fail)]">{error}</p>}
      <Button variant="primary" className="w-full" loading={busy}>Continue</Button>
    </form>
  );
}
