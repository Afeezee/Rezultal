import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * RLS-scoped database client factory.
 *
 * Connects as the Neon `authenticated` role via DATABASE_AUTHENTICATED_URL and
 * forwards a Clerk session JWT as the auth token. Neon RLS exposes the JWT's
 * `sub` claim to Postgres as `auth.user_id()`, which every RLS policy keys off.
 *
 * This is the ONLY client that should serve per-user data in request handlers.
 * Because the connection runs as `authenticated`, Postgres RLS enforces
 * isolation even if application code has a bug — a lecturer cannot read another
 * course's scores, a student cannot read a peer's results, etc.
 *
 * Usage (once Clerk is wired in Step 2):
 *
 *   const { getToken } = await auth();
 *   const token = await getToken();          // Clerk session JWT
 *   const rls = getRlsDb(token);
 *   const rows = await rls.select().from(scores);   // RLS-filtered
 */
if (!process.env.DATABASE_AUTHENTICATED_URL) {
  // Not thrown at import time in dev before Neon is provisioned; the factory
  // below throws lazily so the app can still boot for non-DB routes.
}

export function getRlsDb(authToken: string | null | undefined) {
  const url = process.env.DATABASE_AUTHENTICATED_URL;
  if (!url) {
    throw new Error(
      "DATABASE_AUTHENTICATED_URL is not set — see .env.example",
    );
  }
  if (!authToken) {
    throw new Error(
      "getRlsDb requires a Clerk session token; got none. Is the request authenticated?",
    );
  }

  const sql = neon(url, { authToken: () => Promise.resolve(authToken) });
  return drizzle(sql, { schema });
}

export type RlsDb = ReturnType<typeof getRlsDb>;
