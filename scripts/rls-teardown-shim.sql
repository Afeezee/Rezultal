-- ============================================================================
-- Fix "anonymous role already exists" when adding a provider under Neon's
-- Data API → Settings → Authentication in the console.
--
-- scripts/rls-bootstrap.sql created a local `anonymous` role purely to mirror
-- what Neon provisions, but nothing in this app actually uses it (no policy,
-- no grant references it). Neon's own provisioning collides with it. This
-- script drops ONLY that unused role — verified via pg_shdepend to have zero
-- dependents before this was written.
--
-- Deliberately does NOT touch `authenticated`, `auth.*`, or `app.*` — the
-- `authenticated` role alone has 101 dependents in this schema, including
-- every one of the 73 tested RLS policies. If Neon's console also reports a
-- conflict on `authenticated` (it may already just adopt/reuse it — untested),
-- stop and figure out the correct handling before touching it; dropping it
-- would cascade-delete every RLS policy in the database.
-- ============================================================================

drop role if exists anonymous;
