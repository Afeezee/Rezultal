import { sql } from "drizzle-orm";
import { pgTable, text, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { semesterEnum, staffRoleEnum } from "./enums";
import { classes, courses, departments } from "./org";
import {
  adminWritePolicies,
  authUserId,
  currentHodDeptId,
  currentStaffDeptId,
  currentStaffId,
  isAdmin,
  selectPolicy,
} from "./rls";

export const students = pgTable(
  "students",
  {
    id: pk(),
    // Clerk user id (JWT `sub`). RLS policies match this against auth.user_id().
    // Nullable: the registry can pre-load student records before the student
    // has an account; linking happens at sign-up (email match or matric claim).
    clerkUserId: text("clerk_user_id").unique(),
    matricNo: varchar("matric_no", { length: 32 }).notNull().unique(),
    // Institutional/personal email on record. If a new sign-up's email matches
    // this, the account auto-links to the record instantly — the verified fast
    // path for students to get their dashboard without admin involvement.
    email: text("email").unique(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    // Optional guardian contact for result-release notifications.
    parentEmail: text("parent_email"),
  },
  (t) => [
    // A student sees only their own record (direct match — no subquery, so no
    // RLS recursion on this table)...
    selectPolicy(
      "students_self_select",
      sql`${t.clerkUserId} = ${authUserId}`,
    ),
    // ...staff see students in their department (course rosters)...
    selectPolicy(
      "students_dept_staff_select",
      sql`${t.departmentId} = ${currentStaffDeptId}`,
    ),
    // ...admins see everyone.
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
    role: staffRoleEnum("role").notNull().default("lecturer"),
  },
  (t) => [
    selectPolicy("staff_self_select", sql`${t.clerkUserId} = ${authUserId}`),
    // An HOD sees the staff in their own department.
    selectPolicy(
      "staff_hod_dept_select",
      sql`${t.departmentId} = ${currentHodDeptId}`,
    ),
    selectPolicy("staff_admin_select", isAdmin),
    ...adminWritePolicies("staff"),
  ],
);

// Which lecturer teaches which course in a given session/semester. Not in the
// original spec, but required to enforce the RLS rule "a lecturer may access
// scores only for courses they teach" — there was otherwise no lecturer↔course
// link. Supports co-teaching (multiple rows per course).
export const teachingAssignments = pgTable(
  "teaching_assignments",
  {
    id: pk(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    session: varchar("session", { length: 9 }).notNull(), // "2023/2024"
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("teaching_assignments_unique").on(
      t.staffId,
      t.courseId,
      t.session,
      t.semester,
    ),
    // A lecturer sees their own assignments; admins see all.
    selectPolicy(
      "teaching_assignments_self_select",
      sql`${t.staffId} = ${currentStaffId}`,
    ),
    selectPolicy("teaching_assignments_admin_select", isAdmin),
    ...adminWritePolicies("teaching_assignments"),
  ],
);
