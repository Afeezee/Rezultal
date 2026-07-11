import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import {
  CourseCard,
  type ClassOption,
  type CourseInfo,
  type StaffOption,
} from "./CourseManager";

export default async function AdminCoursesPage() {
  await requireRole("admin");

  const client = await clerkClient();
  const [courses, departments, staffRows, classes, assignments, enrolments, { data: clerkUsers }] =
    await Promise.all([
      db.query.courses.findMany(),
      db.query.departments.findMany(),
      db.query.staff.findMany(),
      db.query.classes.findMany(),
      db.query.teachingAssignments.findMany(),
      db.query.enrolments.findMany({ columns: { courseId: true, session: true, semester: true } }),
      client.users.getUserList({ limit: 200 }),
    ]);

  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const userLabel = new Map(
    clerkUsers.map((u) => [
      u.id,
      [u.firstName, u.lastName].filter(Boolean).join(" ") ||
        u.primaryEmailAddress?.emailAddress ||
        u.id,
    ]),
  );
  const staffLabel = (s: (typeof staffRows)[number]) =>
    `${userLabel.get(s.clerkUserId) ?? s.clerkUserId.slice(0, 12)} (${deptName.get(s.departmentId) ?? "?"}${s.role === "hod" ? ", HOD" : ""})`;
  const staffById = new Map(staffRows.map((s) => [s.id, s]));

  // Enrolment counts per (course, session, semester).
  const enrolCount = new Map<string, number>();
  for (const e of enrolments) {
    const k = `${e.courseId}|${e.session}|${e.semester}`;
    enrolCount.set(k, (enrolCount.get(k) ?? 0) + 1);
  }

  const courseInfos: CourseInfo[] = courses
    .map((c) => {
      // Offerings = union of teaching assignments and enrolments for the course.
      const keys = new Set<string>();
      for (const a of assignments.filter((a) => a.courseId === c.id)) {
        keys.add(`${a.session}|${a.semester}`);
      }
      for (const k of enrolCount.keys()) {
        if (k.startsWith(`${c.id}|`)) keys.add(k.slice(c.id.length + 1));
      }
      const offerings = [...keys]
        .map((k) => {
          const [session, semester] = k.split("|") as [string, "first" | "second"];
          return {
            session,
            semester,
            enrolled: enrolCount.get(`${c.id}|${k}`) ?? 0,
            lecturers: assignments
              .filter((a) => a.courseId === c.id && a.session === session && a.semester === semester)
              .map((a) => {
                const s = staffById.get(a.staffId);
                return {
                  assignmentId: a.id,
                  label: s ? staffLabel(s) : a.staffId.slice(0, 8),
                };
              }),
          };
        })
        .sort((a, b) =>
          a.session === b.session
            ? a.semester.localeCompare(b.semester)
            : b.session.localeCompare(a.session),
        );

      return {
        id: c.id,
        code: c.code,
        title: c.title,
        departmentName: deptName.get(c.departmentId) ?? "—",
        offerings,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));

  const staffOptions: StaffOption[] = staffRows.map((s) => ({ id: s.id, label: staffLabel(s) }));
  const classOptions: ClassOption[] = classes.map((c) => ({
    id: c.id,
    label: `${c.level}L · ${c.entryYear} entry · ${deptName.get(c.departmentId) ?? "?"}`,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Course management</h1>
        <p className="text-black/60 dark:text-white/60">
          Assign lecturers to course offerings and enrol student cohorts. This
          is what makes a course appear on a lecturer&apos;s dashboard and puts
          students on its roster.
        </p>
      </div>

      {courseInfos.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">No courses yet.</p>
      ) : (
        <div className="space-y-4">
          {courseInfos.map((c) => (
            <CourseCard
              key={c.id}
              course={c}
              staffOptions={staffOptions}
              classOptions={classOptions}
            />
          ))}
        </div>
      )}
    </div>
  );
}
