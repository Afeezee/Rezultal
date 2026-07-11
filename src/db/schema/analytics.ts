import { sql } from "drizzle-orm";
import {
  boolean,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, pk } from "./_shared";
import { classificationEnum, scopeTypeEnum, semesterEnum } from "./enums";
import { students } from "./people";
import {
  currentHodDeptId,
  currentStudentId,
  isAdmin,
  selectPolicy,
} from "./rls";

// SQL: does the given (scope_type, scope_id) fall within the caller's HOD
// department (directly, or via its faculty/courses/classes)?
function hodScopeMatch(scopeType: unknown, scopeId: unknown) {
  return sql`(
    (${scopeType} = 'department' and ${scopeId} = ${currentHodDeptId})
    or (${scopeType} = 'faculty' and ${scopeId} = (select d.faculty_id from departments d where d.id = ${currentHodDeptId}))
    or (${scopeType} = 'course' and ${scopeId} in (select c.id from courses c where c.department_id = ${currentHodDeptId}))
    or (${scopeType} = 'class' and ${scopeId} in (select cl.id from classes cl where cl.department_id = ${currentHodDeptId}))
  )`;
}

// SQL: is this a course scope for a course the caller teaches?
function lecturerCourseScopeMatch(scopeType: unknown, scopeId: unknown) {
  return sql`(${scopeType} = 'course' and app.caller_teaches(${scopeId}))`;
}

// Deterministic per-student GPA/CGPA per session/semester (computed by the
// unit-tested calculation engine, never the LLM). Writes happen via the owner
// client, so only SELECT policies exist for authenticated users.
export const gpaRecords = pgTable(
  "gpa_records",
  {
    id: pk(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
    gpa: numeric("gpa", { precision: 3, scale: 2 }).notNull(),
    cgpa: numeric("cgpa", { precision: 3, scale: 2 }).notNull(),
    classification: classificationEnum("classification").notNull(),
  },
  (t) => [
    unique("gpa_records_unique").on(t.studentId, t.session, t.semester),
    selectPolicy(
      "gpa_records_self_select",
      sql`${t.studentId} = ${currentStudentId}`,
    ),
    selectPolicy(
      "gpa_records_hod_select",
      sql`${t.studentId} in (select s.id from students s where s.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("gpa_records_admin_select", isAdmin),
  ],
);

// Rolled-up statistics per scope. scope_id is polymorphic (course/class/
// department/faculty id) — no FK, resolved in application code by scope_type.
export const aggregates = pgTable(
  "aggregates",
  {
    id: pk(),
    scopeType: scopeTypeEnum("scope_type").notNull(),
    scopeId: uuid("scope_id").notNull(),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
    meanScore: numeric("mean_score", { precision: 5, scale: 2 }),
    passRate: numeric("pass_rate", { precision: 5, scale: 2 }), // percent
    gradeDistribution: jsonb("grade_distribution").$type<
      Record<string, number>
    >(),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique("aggregates_unique").on(
      t.scopeType,
      t.scopeId,
      t.session,
      t.semester,
    ),
    selectPolicy(
      "aggregates_lecturer_select",
      lecturerCourseScopeMatch(t.scopeType, t.scopeId),
    ),
    selectPolicy(
      "aggregates_hod_select",
      hodScopeMatch(t.scopeType, t.scopeId),
    ),
    selectPolicy("aggregates_admin_select", isAdmin),
  ],
);

// Cached LLM narrative per scope. `stale` is flipped true when the underlying
// aggregate changes; regeneration is lazy/queued, never on page render.
export const llmInsights = pgTable(
  "llm_insights",
  {
    id: pk(),
    scopeType: scopeTypeEnum("scope_type").notNull(),
    scopeId: uuid("scope_id").notNull(),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
    insightText: text("insight_text").notNull(),
    modelUsed: text("model_used").notNull(),
    generatedAt: createdAt(),
    stale: boolean("stale").notNull().default(false),
  },
  (t) => [
    unique("llm_insights_unique").on(
      t.scopeType,
      t.scopeId,
      t.session,
      t.semester,
    ),
    // Student: only their own personal insight.
    selectPolicy(
      "llm_insights_student_select",
      sql`(${t.scopeType} = 'student' and ${t.scopeId} = ${currentStudentId})`,
    ),
    // Lecturer: insights for courses they teach.
    selectPolicy(
      "llm_insights_lecturer_select",
      lecturerCourseScopeMatch(t.scopeType, t.scopeId),
    ),
    // HOD: insights scoped to their department/faculty/courses/classes.
    selectPolicy(
      "llm_insights_hod_select",
      hodScopeMatch(t.scopeType, t.scopeId),
    ),
    selectPolicy("llm_insights_admin_select", isAdmin),
  ],
);
