import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

// Load .env.local first (developer-local, gitignored), then .env as fallback.
// Next.js does this automatically for the app, but standalone scripts must be
// explicit — `dotenv/config` alone only reads `.env`.
config({ path: [".env.local", ".env"] });

/**
 * Minimal Neon connectivity check. Run with `npm run db:check` once
 * DATABASE_URL points at a real Neon database.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || url.includes("<host>")) {
    console.error(
      "✗ DATABASE_URL is unset or still a placeholder. Fill it in .env.local first.",
    );
    process.exit(1);
  }

  const sql = neon(url);
  const rows = await sql`select version() as version, now() as now`;
  const { version, now } = rows[0] as { version: string; now: string };
  console.log("✓ Connected to Neon");
  console.log("  server:", version.split(",")[0]);
  console.log("  time:  ", now);
}

main().catch((err) => {
  console.error("✗ Connection failed:", err.message);
  process.exit(1);
});
