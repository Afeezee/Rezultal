import { config } from "dotenv";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"] });
neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;

/**
 * Drop-in replacement for `drizzle-kit migrate`, using Node's native WebSocket
 * (drizzle-kit's bundled `ws` fails on some networks). Reads
 * drizzle/meta/_journal.json, applies any migration not yet recorded in
 * drizzle.__drizzle_migrations, and records it exactly the way drizzle-kit
 * does (sha256 of file content + journal `when`), so the two runners stay
 * interchangeable.
 */
interface JournalEntry {
  idx: number;
  when: number;
  tag: string;
}

async function main() {
  const root = resolve(import.meta.dirname, "..");
  const journal = JSON.parse(
    readFileSync(resolve(root, "drizzle/meta/_journal.json"), "utf8"),
  ) as { entries: JournalEntry[] };

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query(`create schema if not exists drizzle`);
    await client.query(`
      create table if not exists drizzle.__drizzle_migrations (
        id serial primary key,
        hash text not null,
        created_at bigint
      )`);

    const done = await client.query(
      `select hash from drizzle.__drizzle_migrations`,
    );
    const applied = new Set(done.rows.map((r) => r.hash as string));

    let ran = 0;
    for (const entry of journal.entries) {
      const file = resolve(root, `drizzle/${entry.tag}.sql`);
      const sqlText = readFileSync(file, "utf8");
      const hash = createHash("sha256").update(sqlText).digest("hex");
      if (applied.has(hash)) continue;

      const statements = sqlText
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean);

      await client.query("begin");
      try {
        for (const stmt of statements) {
          await client.query(stmt);
        }
        await client.query(
          `insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)`,
          [hash, entry.when],
        );
        await client.query("commit");
      } catch (e) {
        await client.query("rollback");
        throw new Error(`migration ${entry.tag} failed: ${(e as Error).message}`);
      }
      console.log(`✓ Applied ${entry.tag} (${statements.length} statements)`);
      ran++;
    }
    if (ran === 0) console.log("✓ No pending migrations.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error("✗", e.message);
  process.exit(1);
});
