import "server-only";
import { auth } from "@clerk/nextjs/server";
import { getRlsDb, type RlsDb } from "./rls";

/**
 * Returns an RLS-scoped Drizzle client bound to the current request's Clerk
 * user. Every per-user read/write in a server component or route handler should
 * go through this, so Postgres RLS (`auth.user_id()`) enforces isolation.
 *
 * Neon Authorize must be configured with Clerk's JWKS endpoint, and the Clerk
 * session token carries `sub` = the user id that RLS policies key off. The
 * default session token works — no custom JWT template is required for `sub`.
 *
 * Throws if the request is unauthenticated; callers already behind the
 * middleware/`requireRole` guards can rely on a token being present.
 */
export async function getScopedDb(): Promise<RlsDb> {
  const { getToken } = await auth();
  const token = await getToken();
  return getRlsDb(token);
}
