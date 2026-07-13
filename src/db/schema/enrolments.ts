import { sql } from "drizzle-orm";
import { pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { semesterEnum } from "./enums";
import { courses } from "./org";
import { staff, students } from "./people";
import {
  adminWritePolicies,
  callerAssigned,
  currentHodDeptId,
  currentStaffId,
  currentStudentId,
  isAdmin,
  selectPolicy,
  writePolicies,
} from "./rls";

// A student taking a course in a session/semester. Created IN BULK by the
// Phase 1 import (cohort membership × courses offered at that level) — not
// one-by-one by admins.
export const enrolments = pgTable(
  "enrolments",
  {
    id: pk(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("enrolments_unique").on(
      t.studentId,
      t.courseId,
      t.session,
      t.semester,
    ),
    selectPolicy(
      "enrolments_self_select",
      sql`${t.studentId} = ${currentStudentId}`,
    ),
    // Lecturer sees enrolments for courses they're assigned to.
    selectPolicy("enrolments_lecturer_select", callerAssigned(t.courseId)),
    // HOD sees enrolments for courses in their department.
    selectPolicy(
      "enrolments_hod_select",
      sql`${t.courseId} in (select c.id from courses c where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("enrolments_admin_select", isAdmin),
    ...adminWritePolicies("enrolments"),
  ],
);

// HOD assigns a lecturer to a course offering (within their own department).
// Lecturers never self-assign.
export const courseAssignments = pgTable(
  "course_assignments",
  {
    id: pk(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("course_assignments_unique").on(
      t.courseId,
      t.staffId,
      t.session,
      t.semester,
    ),
    // A lecturer sees their own assignments.
    selectPolicy(
      "course_assignments_self_select",
      sql`${t.staffId} = ${currentStaffId}`,
    ),
    // HOD sees + manages assignments for courses in their department.
    selectPolicy(
      "course_assignments_hod_select",
      sql`${t.courseId} in (select c.id from courses c where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("course_assignments_admin_select", isAdmin),
    ...writePolicies(
      "course_assignments_hod",
      sql`(${t.courseId} in (select c.id from courses c where c.department_id = ${currentHodDeptId}) or ${isAdmin})`,
    ),
  ],
);
