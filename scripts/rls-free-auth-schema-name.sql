-- ============================================================================
-- Free up the schema name `auth` for Neon's pg_session_jwt extension to
-- create its own, WITHOUT dropping anything. Same reasoning as
-- rls-free-authenticated-name.sql: Postgres binds function calls inside
-- policies and other functions to the specific function OID, not a
-- schema-qualified name, so renaming the schema is transparent to every
-- dependent (2 policies reference auth.user_id() directly; the app.*
-- SECURITY DEFINER helpers reference it indirectly; both keep working).
--
-- After Neon successfully finishes provisioning (creating a fresh `auth`
-- schema with real auth.user_id()/auth.session() via pg_session_jwt), run
-- scripts/rls-adopt-neon-role.sql, which re-points the app.* functions (and
-- the role) onto Neon's real infrastructure. That script will need extending
-- to also re-point the 2 policies that reference auth.user_id() directly.
--
-- Idempotent-ish: safe to re-run.
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'auth')
     and not exists (select 1 from pg_namespace where nspname = 'auth_shim') then
    alter schema auth rename to auth_shim;
  end if;
end $$;
