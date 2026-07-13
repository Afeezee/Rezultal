-- ============================================================================
-- (Re)create the `app` schema SECURITY DEFINER identity helpers against the
-- CURRENT table set. Run after any migration that changes the tables these
-- reference (students, staff, course_assignments, college_officers).
--
-- SECURITY DEFINER = they run as the owner and BYPASS RLS internally, which
-- is what prevents infinite recursion in students/staff self-policies.
-- Idempotent.
-- ============================================================================

-- Allow creating these before the tables they reference exist (the 0000
-- migration's policies call them, so they must exist first). Bodies are
-- validated at call time instead.
set check_function_bodies = off;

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
  where clerk_user_id = auth.user_id() and subrole = 'hod'
$$;

-- College officer scoping: the college an admin is restricted to, or null for
-- super-admins (no officer row = unrestricted).
create or replace function app.officer_college() returns uuid
  language sql stable security definer set search_path = public, pg_temp
as $$
  select college_id from college_officers where clerk_user_id = auth.user_id()
$$;

-- Replaces the old app.caller_teaches(): assignment now lives in
-- course_assignments (HOD-assigned), not teaching_assignments.
create or replace function app.caller_assigned(course uuid) returns boolean
  language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from course_assignments ca
    join staff st on st.id = ca.staff_id
    where st.clerk_user_id = auth.user_id() and ca.course_id = course
  )
$$;

drop function if exists app.caller_teaches(uuid);

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
