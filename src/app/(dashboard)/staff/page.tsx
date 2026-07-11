import Link from "next/link";
import { requireRole } from "@/lib/roles";
import { currentStaff, listMyCourseOfferings } from "@/lib/auth/context";

export default async function StaffDashboard() {
  await requireRole("staff");
  const staff = await currentStaff();

  if (!staff) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Staff dashboard</h1>
        <p className="text-black/60 dark:text-white/60">
          Your account isn&apos;t linked to a staff record yet. Please contact
          the admin office.
        </p>
      </div>
    );
  }

  const offerings = await listMyCourseOfferings(staff.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Your courses</h1>
        <p className="text-black/60 dark:text-white/60 capitalize">{staff.role}</p>
      </div>

      {offerings.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          You have no course assignments yet.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {offerings.map((o) => (
            <Link
              key={o.offeringId}
              href={`/staff/courses/${o.courseId}?session=${encodeURIComponent(
                o.session,
              )}&semester=${o.semester}`}
              className="rounded-lg border border-black/10 p-4 hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
            >
              <p className="font-semibold">{o.code}</p>
              <p className="text-sm text-black/60 dark:text-white/60">{o.title}</p>
              <p className="mt-2 text-xs text-black/40 dark:text-white/40">
                {o.session} · {o.semester === "first" ? "First" : "Second"} semester
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
