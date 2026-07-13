import { sql, type SQL } from "drizzle-orm";
import { pgPolicy } from "drizzle-orm/pg-core";
import { authenticatedRole } from "drizzle-orm/neon";

/**
 * Reusable SQL fragments for Row-Level Security policies.
 *
 * Identity is resolved through SECURITY DEFINER functions in the `app` schema
 * (defined/refreshed by scripts/rls-refresh-helpers.sql). They run as the
 * table owner, so they BYPASS RLS internally — this prevents infinite
 * recursion when a policy on `students`/`staff` needs to look the caller up in
 * that same table.
 *
 * The functions build on Neon RLS's `pg_session_jwt` extension (live on this
 * project):
 *   - auth.user_id()  → Clerk user id (JWT `sub`)
 *   - auth.session()  → full verified JWT payload as jsonb
 *
 * The Clerk session token carries a flat claim `role`
 * (`{{user.public_metadata.role}}`), so the coarse role lives at the top
 * level of the JWT payload.
 */

/** Clerk user id of the current request. */
export const authUserId = sql`auth.user_id()`;

/** True when the caller is an admin (super-admin OR college officer). */
export const isAdmin = sql`app.is_admin()`;

/** id of the students row owned by the caller (null if not a student). */
export const currentStudentId = sql`app.current_student_id()`;

/** id of the staff row owned by the caller (null if not staff). */
export const currentStaffId = sql`app.current_staff_id()`;

/** department_id of the caller's staff row (any subrole), else null. */
export const currentStaffDeptId = sql`app.current_staff_dept()`;

/** department_id if the caller is an HOD, else null. */
export const currentHodDeptId = sql`app.current_hod_dept()`;

/**
 * college_id the caller is scoped to as a college officer, else null.
 * Super-admins have no officer row → null → unrestricted (their access comes
 * from is_admin(); officer restriction is applied where relevant).
 */
export const officerCollegeId = sql`app.officer_college()`;

/** True when an admin may act on the given college: super-admin or its officer. */
export function adminForCollege(collegeId: SQL | unknown): SQL {
  return sql`(app.is_admin() and (app.officer_college() is null or app.officer_college() = ${collegeId}))`;
}

/** True when the caller is assigned to teach the given course (any offering). */
export function callerAssigned(courseId: SQL | unknown): SQL {
  return sql`app.caller_assigned(${courseId})`;
}

// ── Policy factories ─────────────────────────────────────────────────────────
// All policies target the Neon `authenticated` role and are PERMISSIVE, so
// multiple SELECT policies on a table OR together. Verbs are kept split
// (SELECT vs INSERT/UPDATE/DELETE) per the spec — never one blanket policy.

/** A permissive SELECT policy. */
export function selectPolicy(name: string, using: SQL) {
  return pgPolicy(name, { for: "select", to: authenticatedRole, using });
}

/** INSERT + UPDATE + DELETE, each its own policy, all gated by `cond`. */
export function writePolicies(prefix: string, cond: SQL) {
  return [
    pgPolicy(`${prefix}_insert`, {
      for: "insert",
      to: authenticatedRole,
      withCheck: cond,
    }),
    pgPolicy(`${prefix}_update`, {
      for: "update",
      to: authenticatedRole,
      using: cond,
      withCheck: cond,
    }),
    pgPolicy(`${prefix}_delete`, {
      for: "delete",
      to: authenticatedRole,
      using: cond,
    }),
  ];
}

/** Admin-only writes (split per verb). */
export function adminWritePolicies(prefix: string) {
  return writePolicies(`${prefix}_admin`, isAdmin);
}
