import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { env } from "@/lib/env";
import { cachedCredits } from "@/lib/clothsy/client";
import { budgetStatus } from "@/lib/claude/budget";
import { handle } from "@/lib/http";

export const GET = handle(async () => {
  let db = "ok";
  try { await (await getDb()).execute(sql`select 1`); } catch { db = "down"; }
  const credits = await cachedCredits();
  const ai = db === "ok" ? await budgetStatus() : null;
  return NextResponse.json({
    db, clothsyCredits: credits, creditReserve: env.CREDIT_RESERVE, mode: { clothsy: env.CLOTHSY_MODE, vlm: env.KASAUTI_VLM_MODE },
    aiSpend: ai ? { spentUsd: Number(ai.spent.toFixed(4)), budgetUsd: ai.budget, open: ai.open } : null, version: "1.0.0",
  }, { status: db === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
});
