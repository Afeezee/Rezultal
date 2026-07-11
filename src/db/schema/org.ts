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

// Institutional hierarchy: faculty → department → (course | class).
// Reference data: readable by any authenticated user, writable only by admin.

export const faculties = pgTable(
  "faculties",
  {
    id: pk(),
    name: text("name").notNull().unique(),
  },
  () => [
    selectPolicy("faculties_select", sql`true`),
    ...adminWritePolicies("faculties"),
  ],
);

export const departments = pgTable(
  "departments",
  {
    id: pk(),
    facultyId: uuid("faculty_id")
      .notNull()
      .references(() => faculties.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
  },
  () => [
    selectPolicy("departments_select", sql`true`),
    ...adminWritePolicies("departments"),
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
    level: integer("level").notNull(), // 100, 200, ...
    semester: semesterEnum("semester").notNull(),
  },
  (t) => [
    unique("courses_code_unique").on(t.code),
    selectPolicy("courses_select", sql`true`),
    ...adminWritePolicies("courses"),
  ],
);

// A "class" is a cohort: a department's students who entered in a given year
// and are currently at a given level.
export const classes = pgTable(
  "classes",
  {
    id: pk(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    level: integer("level").notNull(),
    entryYear: integer("entry_year").notNull(),
  },
  (t) => [
    unique("classes_dept_level_entry_unique").on(
      t.departmentId,
      t.level,
      t.entryYear,
    ),
    selectPolicy("classes_select", sql`true`),
    ...adminWritePolicies("classes"),
  ],
);
