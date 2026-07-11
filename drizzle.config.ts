import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Load .env.local first (gitignored), then .env. drizzle-kit runs outside
// Next.js, so it won't pick up .env.local on its own.
config({ path: [".env.local", ".env"] });

// Migrations run as the database owner (full privileges), never the
// RLS-restricted `authenticated` role. Use DATABASE_URL for that.
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — see .env.example");
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  // We author RLS policies declaratively in the schema via drizzle-orm's
  // pgPolicy/crudPolicy, so let drizzle-kit manage them in migrations.
  entities: {
    roles: {
      provider: "neon",
    },
  },
  verbose: true,
  strict: true,
});
