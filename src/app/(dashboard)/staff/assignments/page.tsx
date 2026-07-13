import { desc, eq } from "drizzle-orm";
import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { courseAssignments, courses, enrolments, staff } from "@/db/schema";
import { currentStaff } from "@/lib/auth/context";
import { PageHeader } from "@/components/ui/PageHeader";
import { CourseAssignmentTable, type AssignableCourse, type LecturerOption } from "@/components/CourseAssignmentTable";
import { assignLecturer, removeAssignment } from "./actions";

export default async function AssignmentsPage() {
  await requireRole("staff", "admin");
  const me = await currentStaff();

  if (!me || me.subrole !== "hod") {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Lecturer assignments</h1>
        <p className="text-black/60 dark:text-white/60">
          Only a Head of Department can assign lecturers to courses. If
          you&apos;re an HOD and see this, ask an admin to set your subrole.
        </p>
      </div>
    );
  }

  const deptCourses = await db
    .select()
    .from(courses)
    .where(eq(courses.departmentId, me.departmentId))
    .orderBy(courses.level, courses.code);

  const deptStaff = await db
    .select()
    .from(staff)
    .where(eq(staff.departmentId, me.departmentId));

  const assignments = await db
    .select({
      id: courseAssignments.id,
      courseId: courseAssignments.courseId,
      staffId: courseAssignments.staffId,
      session: courseAssignments.session,
      semester: courseAssignments.semester,
    })
    .from(courseAssignments);

  const latestSession =
    (
      await db
        .select({ session: enrolments.session })
        .from(enrolments)
        .orderBy(desc(enrolments.session))
        .limit(1)
    )[0]?.session ?? `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;

  // Resolve Clerk names for the department's staff.
  const client = await clerkClient();
  const { data: users } = await client.users.getUserList({
    userId: deptStaff.map((s) => s.clerkUserId),
    limit: 100,
  });
  const nameById = new Map(
    users.map((u) => [
      u.id,
      [u.firstName, u.lastName].filter(Boolean).join(" ") ||
        u.primaryEmailAddress?.emailAddress ||
        u.id.slice(0, 10),
    ]),
  );
  const staffLabel = (s: (typeof deptStaff)[number]) =>
    `${nameById.get(s.clerkUserId) ?? s.clerkUserId.slice(0, 10)}${s.subrole === "hod" ? " (HOD)" : ""}`;
  const staffNameById = new Map(deptStaff.map((s) => [s.id, staffLabel(s)]));

  const cards: AssignableCourse[] = deptCourses.map((c) => ({
    courseId: c.id,
    code: c.code,
    title: c.title,
    level: c.level,
    semester: c.semester,
    departmentId: me.departmentId,
    assignments: assignments
      .filter((a) => a.courseId === c.id)
      .map((a) => ({
        id: a.id,
        lecturer: staffNameById.get(a.staffId) ?? "unknown",
        session: a.session,
        semester: a.semester,
      })),
  }));

  const lecturers: LecturerOption[] = deptStaff.map((s) => ({ id: s.id, label: staffLabel(s) }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lecturer assignments"
        subtitle="Assign lecturers in your department to course offerings. Once assigned, a lecturer can return scores for that cohort-course."
      />
      {cards.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">No courses in your department yet.</p>
      ) : (
        <CourseAssignmentTable
          courses={cards}
          lecturersByDepartment={{ [me.departmentId]: lecturers }}
          defaultSession={latestSession}
          assignAction={assignLecturer}
          removeAction={removeAssignment}
        />
      )}
    </div>
  );
}
