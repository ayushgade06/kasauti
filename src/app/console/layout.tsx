import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Wordmark } from "@/components/brand";
import { getActor } from "@/lib/session";
import { ConsoleNav, CreditsMeter, SignOut } from "./nav";
import { LoginForm } from "./login-form";

export const metadata = { title: { default: "Console", template: "%s · Kasauti console" } };

async function Gate({ children }: { children: React.ReactNode }) {
  await connection();
  const actor = await getActor();
  if (actor.kind === "public")
    return (
      <div className="mx-auto max-w-md px-6 py-24">
        <h1 className="font-display text-3xl">Brand console</h1>
        <p className="mt-3 text-[var(--muted)]">Sign in with the admin token, or redeem a judge code to run live assays.</p>
        <LoginForm />
        <p className="mt-8 text-sm text-[var(--muted)]">
          Just looking? <Link className="text-gold underline-offset-4 hover:underline" href="/judge">Watch a recorded assay</Link> — no sign-in needed.
        </p>
      </div>
    );
  return (
    <>
      <div className="flex items-center justify-end gap-4 border-b border-[var(--rule)] px-6 py-2 text-[12px] text-[var(--muted)] lg:px-10">
        <span>
          Signed in as <strong className="font-semibold text-[var(--fg)]">{actor.kind === "admin" ? "admin" : `judge · ${actor.quota.label}`}</strong>
          {actor.kind === "judge" && <> · <span className="tabular">{actor.quota.left}</span> live renders left</>}
        </span>
        <CreditsMeter />
        <SignOut kind={actor.kind} />
      </div>
      {children}
    </>
  );
}

export default function ConsoleLayout({ children }: LayoutProps<"/console">) {
  return (
    <div className="theme-stone stone-grain min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-[var(--rule)] bg-[color-mix(in_srgb,var(--color-stone)_88%,transparent)] backdrop-blur">
        <div className="flex h-14 items-center gap-8 px-6 lg:px-10">
          <Wordmark href="/console" />
          <Suspense fallback={<span className="h-9" />}><ConsoleNav /></Suspense>
        </div>
      </header>
      <main id="main">
        <Suspense fallback={<div className="px-10 py-16 text-[var(--muted)]">Loading…</div>}>
          <Gate>{children}</Gate>
        </Suspense>
      </main>
    </div>
  );
}
