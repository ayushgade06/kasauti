import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ink";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[2px] font-medium tracking-[0.01em] " +
  "transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-out active:translate-y-px " +
  "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45";
const variants: Record<Variant, string> = {
  // Gold is the one primary action per screen.
  primary: "bg-gold text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_1px_0_rgb(0_0_0/0.25)] hover:bg-[#e0bd4c]",
  ink: "bg-ink text-paper hover:bg-[#2c2a27] shadow-[0_1px_0_rgb(0_0_0/0.2)]",
  secondary: "border border-[var(--rule)] bg-transparent text-[var(--fg)] hover:border-[color-mix(in_srgb,var(--fg)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--fg)_4%,transparent)]",
  ghost: "text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[color-mix(in_srgb,var(--fg)_6%,transparent)]",
  danger: "border border-[color-mix(in_srgb,var(--st-fail)_45%,transparent)] text-[var(--st-fail)] hover:bg-[color-mix(in_srgb,var(--st-fail)_8%,transparent)]",
};
const sizes: Record<Size, string> = { sm: "h-9 px-3 text-[13px]", md: "h-11 px-4 text-sm", lg: "h-12 px-6 text-[15px]" };

export const buttonClass = (variant: Variant = "secondary", size: Size = "md", className?: string) => cn(base, variants[variant], sizes[size], className);

function Spinner() {
  return <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />;
}

export function Button({ variant, size, loading, className, children, disabled, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button {...p} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, children, ...p }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; children: ReactNode }) {
  return <Link {...p} className={buttonClass(variant, size, className)}>{children}</Link>;
}
