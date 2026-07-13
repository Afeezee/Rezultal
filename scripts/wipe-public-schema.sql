-- ============================================================================
-- REBUILD WIPE (owner-approved 2026-07-12): drop every table/enum in `public`
-- plus drizzle's migration journal, so the new template-driven schema can be
-- applied as a fresh 0000 migration.
--
-- Deliberately preserved:
--   - the `auth` schema + pg_session_jwt (Neon RLS infrastructure)
--   - the `authenticated` role and its default privileges
--   - the `app` schema; its SECURITY DEFINER helpers are refreshed afterwards
--     by scripts/rls-refresh-helpers.sql (their bodies reference tables by
--     name, so they resolve against the NEW tables once those exist)
-- ============================================================================

drop schema if exists drizzle cascade;

do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('drop table if exists public.%I cascade', r.tablename);
  end loop;
end $$;

do $$
declare r record;
begin
  for r in
    select t.typname
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype = 'e'
  loop
    execute format('drop type if exists public.%I cascade', r.typname);
  end loop;
end $$;
