-- ============================================================================
-- Run AFTER successfully adding Clerk as a provider in the Neon console (Data
-- API → Settings → Authentication → Add provider). That step creates a FRESH
-- `authenticated` role (new OID) and a real `auth` schema with real
-- auth.user_id()/auth.session() (via pg_session_jwt) — assuming
-- rls-free-authenticated-name.sql and rls-free-auth-schema-name.sql were run
-- beforehand to free up those two names for Neon to (re)create.
--
-- This script re-points every RLS policy and every grant from our renamed
-- shim role (`authenticated_shim`) and shim schema (`auth_shim`) onto Neon's
-- real `authenticated` role / `auth` schema, then drops the shims.
--
-- Idempotent: safe to re-run.
-- ============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    raise exception 'role "authenticated" does not exist yet — add Clerk as a provider in the Neon console first';
  end if;
  if not exists (select 1 from pg_namespace where nspname = 'auth') then
    raise exception 'schema "auth" does not exist yet — add Clerk as a provider in the Neon console first';
  end if;
end $$;

-- 1. Re-point every policy currently targeting authenticated_shim onto the
--    new real `authenticated` role.
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public' and 'authenticated_shim' = any(roles)
  loop
    execute format('alter policy %I on %I.%I to authenticated', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- 2. The two policies that reference auth.user_id() DIRECTLY (not via app.*)
--    need their expression re-parsed against the new real auth.user_id(),
--    since ALTER POLICY ... TO only changes the target role, not the
--    USING-clause function binding.
alter policy staff_self_select on staff using (clerk_user_id = auth.user_id());
alter policy students_self_select on students using (clerk_user_id = auth.user_id());

-- 3. Table/schema grants on the new role (it starts with none).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- 4. Re-create the app.* SECURITY DEFINER helpers so they bind to Neon's real
--    auth.user_id()/auth.session() (CREATE OR REPLACE re-resolves the function
--    body against whatever's visible in search_path / schema-qualified right
--    now, i.e. the real `auth` schema).
create or replace function app.is_admin() returns boolean
  language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce((auth.session() ->> 'role') = 'admin', false)
$$;

create or replace function app.current_student_id() returns uuid
  language sql stable security definer set search_path = public, pg_temp
as $$
  select id from students where clerk_user_id = auth.user_id()
$$;

create or replace function app.current_staff_id() returns uuid
  language sql stable security definer set search_path = public, pg_temp
as $$
  select id from staff where clerk_user_id = auth.user_id()
$$;

create or replace function app.current_staff_dept() returns uuid
  language sql stable security definer set search_path = public, pg_temp
as $$
  select department_id from staff where clerk_user_id = auth.user_id()
$$;

create or replace function app.current_hod_dept() returns uuid
  language sql stable security definer set search_path = public, pg_temp
as $$
  select department_id from staff
  where clerk_user_id = auth.user_id() and role = 'hod'
$$;

create or replace function app.caller_teaches(course uuid) returns boolean
  language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from teaching_assignments ta
    join staff st on st.id = ta.staff_id
    where st.clerk_user_id = auth.user_id() and ta.course_id = course
  )
$$;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;

-- 5. authenticated_shim still holds its ORIGINAL table/schema grants from
--    before it was renamed (step 3 above granted the same privileges to the
--    NEW role but never revoked the old ones from the shim). Revoke those so
--    the shim has zero dependents left, then drop it. Guarded so this step is
--    a no-op if the shim was already cleaned up by a previous run.
do $$
declare
  remaining int;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated_shim') then
    revoke all on all tables in schema public from authenticated_shim;
    revoke all on schema public from authenticated_shim;
    revoke all on schema app from authenticated_shim;
    revoke execute on all functions in schema app from authenticated_shim;
    execute 'alter default privileges in schema public revoke all on tables from authenticated_shim';

    select count(*) into remaining from pg_shdepend where refobjid = 'authenticated_shim'::regrole;
    if remaining = 0 then
      drop role authenticated_shim;
    else
      raise notice '% object(s) still depend on authenticated_shim — not dropping it.', remaining;
    end if;
  end if;
end $$;

do $$
declare
  remaining int;
begin
  select count(*) into remaining
  from pg_depend d
  join pg_proc p on p.oid = d.refobjid
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'auth_shim' and d.deptype = 'n';
  if remaining = 0 then
    drop schema if exists auth_shim cascade; -- cascade only drops what's IN auth_shim (its own 2 functions), verified nothing external still depends on them
  else
    raise notice '% object(s) still depend on auth_shim functions — not dropping it.', remaining;
  end if;
end $$;
