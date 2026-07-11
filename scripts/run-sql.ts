import { config } from "dotenv";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"] });

// Node 22+ ships a global WebSocket, which the Neon serverless Pool needs.
neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;

/** Run a .sql file (from scripts/) against DATABASE_URL. Usage: tsx run-sql.ts <file.sql> */
async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: tsx scripts/run-sql.ts <file.sql>");
    process.exit(1);
  }

  const url = process.env.DATABASE_URL;
  if (!url || url.includes("<host>")) {
    console.error("✗ DATABASE_URL is unset or a placeholder.");
    process.exit(1);
  }

  const sqlPath = resolve(import.meta.dirname, file);
  const script = readFileSync(sqlPath, "utf8");

  const pool = new Pool({ connectionString: url });
  try {
    await pool.query(script);
    console.log(`✓ Applied ${file}`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(`✗ failed: ${e.message}`);
  process.exit(1);
});
