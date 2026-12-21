import "server-only";
import { sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { getDb, newId, schema } from "@/lib/db";

/** Opus 5.5 list prices, USD per token. */
export const PRICE = { input: 4 / 1_000_000, output: 20 / 1_000_000 };
export const PER_CALL_HEADROOM = 0.03; // a verify call costs ≈ $0.02
export const HARD_CEILING = 2.0;

export const costOf = (u: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }) =>
  (u.input_tokens + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1) * PRICE.input + u.output_tokens * PRICE.output;

/** Pure guard: may we spend another call? Refuses budgets above the hard ceiling outright. */
export function canSpend(spent: number, budget: number) {
  if (!(budget > 0) || budget > HARD_CEILING) return false;
  return spent + PER_CALL_HEADROOM <= budget;
}

export async function totalSpent() {
  const db = await getDb();
  const [{ s }] = await db.select({ s: sql<string>`coalesce(sum(${schema.llmSpend.costUsd}), 0)` }).from(schema.llmSpend);
  return Number(s);
}

export async function budgetStatus() {
  const spent = await totalSpent();
  return { spent, budget: env.ANTHROPIC_BUDGET_USD, open: canSpend(spent, env.ANTHROPIC_BUDGET_USD) };
}

export async function recordSpend(p: { renderId: string | null; model: string; inputTokens: number; outputTokens: number; costUsd: number }) {
  const db = await getDb();
  await db.insert(schema.llmSpend).values({ id: newId(), ...p, costUsd: p.costUsd.toFixed(5) });
}
