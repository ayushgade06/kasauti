"use client";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";

/**
 * The KHARA seal: a circular stamp, खरा in the centre, "KHARA · VERIFIED FAITHFUL" on the ring, and the date.
 * Only ever rendered for KHARA renders and certified products.
 */
export function SealStamp({ size = 96, date, stamp = true, className, label = "KHARA · VERIFIED FAITHFUL" }: { size?: number; date?: Date | string; stamp?: boolean; className?: string; label?: string }) {
  const reduce = useReducedMotion();
  const d = date ? new Date(date) : null;
  const dateText = d ? d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase() : "";
  const id = `ring-${size}`;
  const seal = (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`Khara seal: verified faithful${d ? `, ${d.toDateString()}` : ""}`}>
      <defs>
        <path id={id} d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
        <radialGradient id={`${id}-g`} cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor="#f0d47a" />
          <stop offset="0.55" stopColor="#d4af37" />
          <stop offset="1" stopColor="#a8861f" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="57" fill={`url(#${id}-g)`} />
      <circle cx="60" cy="60" r="53" fill="none" stroke="#141312" strokeOpacity="0.55" strokeWidth="1" />
      <circle cx="60" cy="60" r="35" fill="none" stroke="#141312" strokeOpacity="0.55" strokeWidth="1" />
      <text fontSize="8.2" letterSpacing="1.6" fill="#141312" fontFamily="var(--font-inter)" fontWeight="700">
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{label}</textPath>
      </text>
      <text x="60" y="66" textAnchor="middle" fontSize="27" fill="#141312" fontFamily="var(--font-tiro)" lang="hi">खरा</text>
      {dateText && <text x="60" y="81" textAnchor="middle" fontSize="6" letterSpacing="1" fill="#141312" fontFamily="var(--font-inter)" fontWeight="600">{dateText}</text>}
    </svg>
  );
  if (!stamp || reduce) return <span className={cn("inline-block -rotate-3", className)}>{seal}</span>;
  return (
    <motion.span
      className={cn("inline-block drop-shadow-[0_6px_14px_rgb(20_19_18/0.28)]", className)}
      initial={{ scale: 1.3, rotate: -8, opacity: 0 }}
      animate={{ scale: 1, rotate: -3, opacity: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {seal}
    </motion.span>
  );
}

/** Small inline seal for cards and table rows. */
export function SealChip({ text = "Try-on verified" }: { text?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)]">
      <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden><circle cx="10" cy="10" r="9" fill="#d4af37" /><circle cx="10" cy="10" r="6.5" fill="none" stroke="#141312" strokeOpacity=".5" strokeWidth=".8" /><path d="M6.5 10.5l2.2 2.2 4.8-5" fill="none" stroke="#141312" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {text}
    </span>
  );
}
