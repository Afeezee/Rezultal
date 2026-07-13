import { eq, inArray, sql } from "drizzle-orm";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { colleges, courses, departments, enrolments } from "@/db/schema";
import { currentOfficerCollege } from "@/lib/auth/context";
import { CourseCatalogue, type CourseItem, type DeptOption } from "./CourseCatalogue";

export default async function AdminCoursesPage() {
  await requireRole("admin");
  const officerCollege = await currentOfficerCollege();

  const deptRows = await db
    .select({
      id: departments.id,
      code: departments.code,
      name: departments.name,
      collegeId: departments.collegeId,
      collegeCode: colleges.code,
    })
    .from(departments)
    .innerJoin(colleges, eq(colleges.id, departments.collegeId))
    .orderBy(colleges.code, departments.code);

  const visibleDepts = officerCollege
    ? deptRows.filter((d) => d.collegeId === officerCollege)
    : deptRows;
  const deptIds = visibleDepts.map((d) => d.id);

  const courseRows = deptIds.length
    ? await db
        .select({
          id: courses.id,
          code: courses.code,
          title: courses.title,
          creditUnits: courses.creditUnits,
          level: courses.level,
          semester: courses.semester,
          departmentId: courses.departmentId,
          enrolmentCount: sql<number>`count(${enrolments.id})::int`,
        })
        .from(courses)
        .leftJoin(enrolments, eq(enrolments.courseId, courses.id))
        .where(inArray(courses.departmentId, deptIds))
        .groupBy(courses.id)
        .orderBy(courses.level, courses.code)
    : [];

  const departmentOptions: DeptOption[] = visibleDepts.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    collegeCode: d.collegeCode,
  }));
  const courseItems: CourseItem[] = courseRows.map((c) => ({ ...c }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Course catalogue</h1>
        <p className="text-black/60 dark:text-white/60">
          Institution-wide course data. Courses at a given department + level +
          semester are what get enrolled to a cohort during workbook import.
          Lecturers are assigned to these by their HOD.
        </p>
      </div>
      {departmentOptions.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          No departments yet. Run <code>npm run db:seed-config</code>.
        </p>
      ) : (
        <CourseCatalogue departments={departmentOptions} courses={courseItems} />
      )}
    </div>
  );
}
