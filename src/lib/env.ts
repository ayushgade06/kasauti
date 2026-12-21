import "server-only";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // "pglite:<dir>" for the zero-setup local database, or a Neon/Postgres URL.
  DATABASE_URL: z.string().default("pglite:./.data/pglite"),
  CLOTHSY_API_KEY: z.string().optional(),
  CLOTHSY_MODE: z.enum(["live", "mock"]).default("mock"),
  ANTHROPIC_API_KEY: z.string().optional(),
  KASAUTI_VLM_MODE: z.enum(["live", "mock"]).default("mock"),
  ANTHROPIC_BUDGET_USD: z.coerce.number().positive().default(1.5),
  SESSION_SECRET: z.string().min(16).default("dev-only-session-secret-change-me"),
  ADMIN_TOKEN: z.string().min(8).default("dev-admin-token"),
  CREDIT_RESERVE: z.coerce.number().int().min(0).default(25),
  CRON_SECRET: z.string().optional(),
  VERCEL_ENV: z.string().optional(),
});

function load() {
  const env = schema.parse(process.env);
  // "production" means a real deployment, not `next start` on a laptop.
  const deployed = env.VERCEL_ENV === "production";
  if (deployed) {
    if (env.CLOTHSY_MODE === "mock" || env.KASAUTI_VLM_MODE === "mock")
      throw new Error("Mock adapters are not allowed in production (NFR-7).");
    if (env.SESSION_SECRET.startsWith("dev-") || env.ADMIN_TOKEN.startsWith("dev-"))
      throw new Error("Set SESSION_SECRET and ADMIN_TOKEN in production.");
    if (env.DATABASE_URL.startsWith("pglite:"))
      throw new Error("Production needs a real DATABASE_URL.");
  }
  if (env.ANTHROPIC_BUDGET_USD > 2) throw new Error("ANTHROPIC_BUDGET_USD may never exceed 2.00.");
  return env;
}

export const env = load();
export const isMockClothsy = env.CLOTHSY_MODE === "mock";
export const isMockVlm = env.KASAUTI_VLM_MODE === "mock";
