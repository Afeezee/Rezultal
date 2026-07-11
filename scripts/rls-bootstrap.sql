-- ============================================================================
-- Rezultal RLS bootstrap
--
-- Provisions everything the declarative RLS policies depend on:
--   1. the `authenticated` / `anonymous` roles (what Neon RLS creates)
--   2. table/schema GRANTs for `authenticated` (RLS then filters rows)
--   3. a LOCAL emulation of Neon RLS's pg_session_jwt (auth.user_id /
--      auth.session), so policies can be exercised without the Neon proxy
--   4. SECURITY DEFINER identity helpers in schema `app` (bypass RLS → no
--      infinite recursion when a students/staff policy looks the caller up)
--
-- Idempotent: safe to re-run. In production, Neon RLS supplies the real
-- pg_session_jwt (verifying Clerk JWTs against the JWKS URL configured under
-- the project's Data API → Settings → Authentication → Add provider); the
-- auth.* shim here is only for local/CI testing. See
-- scripts/rls-teardown-shim.sql to remove the shim before enabling it.
--
-- The Clerk session token must carry a FLAT claim `role` (Sessions →
-- Customize session token → Claims editor → add `role` =
-- `{{user.public_metadata.role}}`) — NOT the whole public_metadata object
-- nested under a `metadata` key. app.is_admin() below reads auth.session()
-- ->> 'role' directly to match.
-- ============================================================================

-- 1. Roles ------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anonymous') then
    create role anonymous nologin noinherit;
  end if;
end $$;

-- Let the current (owner) user SET ROLE authenticated for local RLS testing.
do $$
begin
  execute format('grant authenticated to %I', current_user);
exception
  when duplicate_object then null;
end $$;

-- 2. Grants -----------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- 3. JWT shim (LOCAL ONLY) --------------------------------------------------
create schema if not exists auth;

create or replace function auth.session() returns jsonb
  language sql stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create or replace function auth.user_id() returns text
  language sql stable
as $$
  select auth.session() ->> 'sub'
$$;

grant usage on schema auth to authenticated;
grant execute on function auth.session(), auth.user_id() to authenticated;

-- 4. SECURITY DEFINER identity helpers --------------------------------------
create schema if not exists app;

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
