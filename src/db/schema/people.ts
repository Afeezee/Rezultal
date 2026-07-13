import { sql } from "drizzle-orm";
import { integer, pgTable, text, uuid, varchar } from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { staffSubroleEnum } from "./enums";
import { cohorts, colleges, departments } from "./org";
import {
  adminWritePolicies,
  authUserId,
  currentHodDeptId,
  currentStaffDeptId,
  isAdmin,
  selectPolicy,
} from "./rls";

// Students come from the Phase 1 workbook import, NOT from user-entered forms.
// clerk_user_id is filled in later, when the student signs up and auto-links
// (or claims their matric as a fallback).
export const students = pgTable(
  "students",
  {
    id: pk(),
    clerkUserId: text("clerk_user_id").unique(),
    matricNo: varchar("matric_no", { length: 32 }).notNull().unique(),
    name: text("name").notNull(),
    level: integer("level").notNull(), // from the sheet name, not the matric
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "restrict" }),
    email: text("email").unique(),
    guardianEmail: text("guardian_email"),
  },
  (t) => [
    // A student sees only their own record (direct match — no subquery, so no
    // RLS recursion on this table)...
    selectPolicy("students_self_select", sql`${t.clerkUserId} = ${authUserId}`),
    // ...staff see students in their department (cohort rosters)...
    selectPolicy(
      "students_dept_staff_select",
      sql`${t.departmentId} = ${currentStaffDeptId}`,
    ),
    // ...admins see everyone (college officers filtered in app layer).
    selectPolicy("students_admin_select", isAdmin),
    ...adminWritePolicies("students"),
  ],
);

export const staff = pgTable(
  "staff",
  {
    id: pk(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    subrole: staffSubroleEnum("subrole").notNull().default("lecturer"),
  },
  (t) => [
    selectPolicy("staff_self_select", sql`${t.clerkUserId} = ${authUserId}`),
    // An HOD sees the staff in their own department (to assign courses).
    selectPolicy(
      "staff_hod_dept_select",
      sql`${t.departmentId} = ${currentHodDeptId}`,
    ),
    selectPolicy("staff_admin_select", isAdmin),
    ...adminWritePolicies("staff"),
  ],
);

// Admins come in two scopes: super-admin (role=admin, no row here) and
// college officer (role=admin + a row here scoping them to one college).
export const collegeOfficers = pgTable(
  "college_officers",
  {
    id: pk(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "cascade" }),
  },
  (t) => [
    selectPolicy(
      "college_officers_self_select",
      sql`${t.clerkUserId} = ${authUserId}`,
    ),
    selectPolicy("college_officers_admin_select", isAdmin),
    ...adminWritePolicies("college_officers"),
  ],
);
