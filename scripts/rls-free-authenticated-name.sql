-- ============================================================================
-- Free up the role name `authenticated` for Neon's Data API to create its own,
-- WITHOUT dropping anything. Neon's provisioning wants to CREATE a role
-- literally named `authenticated` and errors if one already exists (our local
-- shim created one). Renaming preserves the role's OID, so every grant and
-- every RLS policy that currently targets it keeps working — Postgres binds
-- `CREATE POLICY ... TO authenticated` and GRANT statements to the role's
-- OID, not its name, so a rename is transparent to them.
--
-- After Neon successfully adds the provider (creating a FRESH `authenticated`
-- role with a NEW OID), run scripts/rls-adopt-neon-role.sql to re-point every
-- policy and grant from `authenticated_shim` (this renamed role) onto Neon's
-- real `authenticated` role, then this shim role can be dropped.
--
-- Idempotent-ish: safe to re-run (no-ops if already renamed).
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated')
     and not exists (select 1 from pg_roles where rolname = 'authenticated_shim') then
    alter role authenticated rename to authenticated_shim;
  end if;
end $$;
