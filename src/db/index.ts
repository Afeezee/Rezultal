import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Owner (privileged) database client.
 *
 * Connects as the database owner via DATABASE_URL and therefore BYPASSES
 * Row-Level Security. Use only for trusted server-side work that legitimately
 * needs to see across users: migrations, the aggregation layer, scheduled
 * jobs, and notification dispatch.
 *
 * NEVER use this client to serve per-user reads/writes in request handlers —
 * those must go through the RLS-scoped client (see ./rls) so `auth.user_id()`
 * enforces isolation.
 */
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — see .env.example");
}

const sql = neon(process.env.DATABASE_URL);

export const db = drizzle(sql, { schema });

export type Db = typeof db;
export { schema };
