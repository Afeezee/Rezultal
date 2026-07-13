import Link from "next/link";
import { requireRole } from "@/lib/roles";
import { currentStaff, listMyAssignments } from "@/lib/auth/context";

export default async function StaffDashboard() {
  await requireRole("staff");
  const me = await currentStaff();

  if (!me) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Staff dashboard</h1>
        <p className="text-black/60 dark:text-white/60">
          Your account isn&apos;t linked to a staff record yet. Ask an admin to
          set you up.
        </p>
      </div>
    );
  }

  const offerings = await listMyAssignments(me.id);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Your courses</h1>
          <p className="text-black/60 dark:text-white/60 capitalize">{me.subrole}</p>
        </div>
        {me.subrole === "hod" && (
          <Link href="/staff/assignments" className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10">
            Assign lecturers
          </Link>
        )}
      </div>

      {offerings.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          You have no course assignments yet. Your HOD assigns lecturers to
          cohort-course sheets.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {offerings.map((o) => (
            <Link
              key={o.assignmentId}
              href={`/staff/courses/${o.courseId}?session=${encodeURIComponent(o.session)}&semester=${o.semester}`}
              className="rounded-lg border border-black/10 p-4 hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
            >
              <p className="font-semibold">{o.code}</p>
              <p className="text-sm text-black/60 dark:text-white/60">{o.title}</p>
              <p className="mt-2 text-xs text-black/40 dark:text-white/40">
                {o.session} · {o.semester === "first" ? "First" : "Second"} · {o.level}L
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
