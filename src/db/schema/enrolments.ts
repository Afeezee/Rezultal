import { sql } from "drizzle-orm";
import { pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { semesterEnum } from "./enums";
import { courses } from "./org";
import { students } from "./people";
import {
  adminWritePolicies,
  callerTeaches,
  currentHodDeptId,
  currentStudentId,
  isAdmin,
  selectPolicy,
} from "./rls";

// A student taking a course in a given session/semester. Scores hang off an
// enrolment (not directly off student+course) so a resit in a later session is
// a distinct record.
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
    session: varchar("session", { length: 9 }).notNull(), // "2023/2024"
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("enrolments_unique").on(
      t.studentId,
      t.courseId,
      t.session,
      t.semester,
    ),
    // Student sees their own enrolments.
    selectPolicy(
      "enrolments_self_select",
      sql`${t.studentId} = ${currentStudentId}`,
    ),
    // Lecturer sees enrolments for courses they teach.
    selectPolicy("enrolments_lecturer_select", callerTeaches(t.courseId)),
    // HOD sees enrolments for courses in their department.
    selectPolicy(
      "enrolments_hod_select",
      sql`${t.courseId} in (select c.id from courses c where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("enrolments_admin_select", isAdmin),
    ...adminWritePolicies("enrolments"),
  ],
);
