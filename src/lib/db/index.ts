import "server-only";
import path from "node:path";
import { env } from "@/lib/env";
import * as schema from "./schema";
import type { NeonDatabase } from "drizzle-orm/neon-serverless";

export type DB = NeonDatabase<typeof schema>;
export { schema };

// One shared instance per server process (survives dev hot reloads).
const g = globalThis as unknown as { __kasautiDb?: Promise<DB> };

async function connect(): Promise<DB> {
  if (env.DATABASE_URL.startsWith("pglite:")) {
    // Zero-setup local Postgres (WASM). Migrations are applied on first use.
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const dir = env.DATABASE_URL.slice("pglite:".length);
    if (dir !== "memory") (await import("node:fs")).mkdirSync(path.resolve(dir), { recursive: true });
    const client = dir === "memory" ? new PGlite() : new PGlite(path.resolve(dir));
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: path.resolve("drizzle") });
    return db as unknown as DB;
  }
  const { Pool, neonConfig } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  if (typeof WebSocket !== "undefined") neonConfig.webSocketConstructor = WebSocket;
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  return drizzle(pool, { schema });
}

export function getDb(): Promise<DB> {
  g.__kasautiDb ??= connect().catch((e) => {
    g.__kasautiDb = undefined;
    throw e;
  });
  return g.__kasautiDb;
}

export const newId = () => crypto.randomUUID();
