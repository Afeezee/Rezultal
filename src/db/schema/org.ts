import { sql } from "drizzle-orm";
import {
  integer,
  pgTable,
  text,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { semesterEnum } from "./enums";
import { adminWritePolicies, selectPolicy } from "./rls";

// Institutional hierarchy: college → department → (course | cohort).
// Reference data: readable by any authenticated user, writable only by admin.

export const colleges = pgTable(
  "colleges",
  {
    id: pk(),
    code: varchar("code", { length: 10 }).notNull().unique(), // "ENG", "SCI"
    name: text("name").notNull(),
  },
  () => [
    selectPolicy("colleges_select", sql`true`),
    ...adminWritePolicies("colleges"),
  ],
);

export const departments = pgTable(
  "departments",
  {
    id: pk(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    code: varchar("code", { length: 10 }).notNull().unique(), // "CPE", "CSC"
    name: text("name").notNull(),
  },
  () => [
    selectPolicy("departments_select", sql`true`),
    ...adminWritePolicies("departments"),
  ],
);

// Per-college parsing vocabulary, editable as DATA so a new college (or a new
// spelling found in a workbook) is data entry, not a code change. One row per
// department.
export const collegeDepartmentConfig = pgTable(
  "college_department_config",
  {
    id: pk(),
    departmentId: uuid("department_id")
      .notNull()
      .unique()
      .references(() => departments.id, { onDelete: "cascade" }),
    // Sheet-name prefixes that mean this department: ["COMP", "CE"]
    sheetPrefixes: text("sheet_prefixes").array().notNull(),
    // Matric-number department codes: ["CE"] in U/25/CE/0643
    matricCodes: text("matric_codes").array().notNull(),
    // Every DEPARTMENT-column spelling (incl. known typos): ["COMP ENGR", ...]
    deptAliases: text("dept_aliases").array().notNull(),
  },
  () => [
    selectPolicy("college_department_config_select", sql`true`),
    ...adminWritePolicies("college_department_config"),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: pk(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    code: varchar("code", { length: 20 }).notNull(),
    title: text("title").notNull(),
    creditUnits: integer("credit_units").notNull(),
    level: integer("level").notNull(), // 100..500
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("courses_code_unique").on(t.code),
    selectPolicy("courses_select", sql`true`),
    ...adminWritePolicies("courses"),
  ],
);

// A cohort is a department-level group for a session — maps 1:1 to a workbook
// sheet (e.g. "COMP 300L" for 2024/2025).
export const cohorts = pgTable(
  "cohorts",
  {
    id: pk(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    level: integer("level").notNull(),
    session: varchar("session", { length: 9 }).notNull(), // "2024/2025"
  },
  (t) => [
    unique("cohorts_dept_level_session_unique").on(
      t.departmentId,
      t.level,
      t.session,
    ),
    selectPolicy("cohorts_select", sql`true`),
    ...adminWritePolicies("cohorts"),
  ],
);
