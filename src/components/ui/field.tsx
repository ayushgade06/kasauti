export const inputClass =
  "h-11 w-full rounded-[2px] border border-[var(--rule)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] placeholder:text-[var(--muted)]/70 focus-visible:border-[var(--focus)] focus-visible:outline-none";

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="mt-0.5 block text-[12px] text-[var(--muted)]">{hint}</span>}
      <span className="mt-2 block">{children}</span>
    </label>
  );
}
