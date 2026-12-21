import { defineConfig } from "drizzle-kit";

// `npm run db:generate` writes SQL to ./drizzle. Apply to Neon with `npm run db:migrate`
// (confirm DATABASE_URL points at the intended branch first). PGlite applies them itself.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
