import { eq, inArray } from "drizzle-orm";
import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { colleges, courseAssignments, courses, departments, staff } from "@/db/schema";
import { currentOfficerCollege } from "@/lib/auth/context";
import { getLatestSessionSemester } from "@/lib/org/query";
import { PageHeader } from "@/components/ui/PageHeader";
import type { AssignableCourse, LecturerOption } from "@/components/CourseAssignmentTable";
import { AdminAssignmentsClient, type DeptFilterOption } from "./AdminAssignmentsClient";
import { adminAssignLecturer, adminRemoveAssignment } from "./actions";

export default async function AdminAssignmentsPage() {
  await requireRole("admin");
  const officerCollege = await currentOfficerCollege();
  const { session: latestSession } = await getLatestSessionSemester(db);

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

  const visibleDepts = officerCollege ? deptRows.filter((d) => d.collegeId === officerCollege) : deptRows;
  const deptIds = visibleDepts.map((d) => d.id);
  const deptLabel = new Map(visibleDepts.map((d) => [d.id, `${d.collegeCode}·${d.code} — ${d.name}`]));

  const courseRows = deptIds.length
    ? await db.select().from(courses).where(inArray(courses.departmentId, deptIds)).orderBy(courses.level, courses.code)
    : [];

  const staffRows = deptIds.length
    ? await db.select().from(staff).where(inArray(staff.departmentId, deptIds))
    : [];

  const courseIds = courseRows.map((c) => c.id);
  const assignmentRows = courseIds.length
    ? await db
        .select({
          id: courseAssignments.id,
          courseId: courseAssignments.courseId,
          staffId: courseAssignments.staffId,
          session: courseAssignments.session,
          semester: courseAssignments.semester,
        })
        .from(courseAssignments)
        .where(inArray(courseAssignments.courseId, courseIds))
    : [];

  const client = await clerkClient();
  const { data: users } = staffRows.length
    ? await client.users.getUserList({ userId: staffRows.map((s) => s.clerkUserId), limit: 100 })
    : { data: [] };
  const nameById = new Map(
    users.map((u) => [
      u.id,
      [u.firstName, u.lastName].filter(Boolean).join(" ") ||
        u.primaryEmailAddress?.emailAddress ||
        u.id.slice(0, 10),
    ]),
  );
  const staffLabel = (s: (typeof staffRows)[number]) =>
    `${nameById.get(s.clerkUserId) ?? s.clerkUserId.slice(0, 10)}${s.subrole === "hod" ? " (HOD)" : ""}`;
  const staffNameById = new Map(staffRows.map((s) => [s.id, staffLabel(s)]));

  const lecturersByDepartment: Record<string, LecturerOption[]> = {};
  for (const s of staffRows) {
    (lecturersByDepartment[s.departmentId] ??= []).push({ id: s.id, label: staffLabel(s) });
  }

  const assignableCourses: AssignableCourse[] = courseRows.map((c) => ({
    courseId: c.id,
    code: c.code,
    title: c.title,
    level: c.level,
    semester: c.semester,
    departmentId: c.departmentId,
    departmentLabel: deptLabel.get(c.departmentId) ?? "—",
    assignments: assignmentRows
      .filter((a) => a.courseId === c.id)
      .map((a) => ({
        id: a.id,
        lecturer: staffNameById.get(a.staffId) ?? "unknown",
        session: a.session,
        semester: a.semester,
      })),
  }));

  const departmentOptions: DeptFilterOption[] = visibleDepts.map((d) => ({
    id: d.id,
    label: `${d.collegeCode}·${d.code} — ${d.name}`,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lecturer assignments"
        subtitle={
          officerCollege
            ? "Assign lecturers to any course in your college. Without an assignment, a lecturer has nothing to return scores for."
            : "Assign lecturers to any course, university-wide. Without an assignment, a lecturer has nothing to return scores for."
        }
      />
      {assignableCourses.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          No courses in scope yet. Run <code>npm run db:seed-config</code> or add courses under Courses.
        </p>
      ) : (
        <AdminAssignmentsClient
          courses={assignableCourses}
          departments={departmentOptions}
          lecturersByDepartment={lecturersByDepartment}
          defaultSession={latestSession}
          assignAction={adminAssignLecturer}
          removeAction={adminRemoveAssignment}
        />
      )}
    </div>
  );
}
