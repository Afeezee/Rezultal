import Link from "next/link";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { getLatestSessionSemester } from "@/lib/org/query";
import { listDepartmentSummaries, listFaculties } from "@/lib/aggregation/query";

export default async function AdminDashboard() {
  await requireRole("admin");

  const { session, semester } = await getLatestSessionSemester(db);
  const [faculties, departments] = await Promise.all([
    listFaculties(db),
    listDepartmentSummaries(db, session, semester),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Admin overview</h1>
          <p className="text-black/60 dark:text-white/60">
            {session} · {semester === "first" ? "First" : "Second"} semester
          </p>
        </div>
        <Link
          href="/admin/link"
          className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
        >
          Link Clerk account
        </Link>
      </div>

      {faculties.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          No faculties/departments set up yet.
        </p>
      ) : (
        faculties.map((f) => {
          const depts = departments.filter((d) => d.facultyId === f.id);
          return (
            <section key={f.id} className="space-y-3">
              <h2 className="text-lg font-medium">Faculty of {f.name}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {depts.map((d) => (
                  <Link
                    key={d.id}
                    href={`/admin/departments/${d.id}?session=${encodeURIComponent(
                      session,
                    )}&semester=${semester}`}
                    className="rounded-lg border border-black/10 p-4 hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                  >
                    <p className="font-semibold">{d.name}</p>
                    <p className="mt-1 text-sm text-black/60 dark:text-white/60">
                      Mean: {d.meanScore ?? "—"} · Pass rate: {d.passRate ?? "—"}%
                    </p>
                  </Link>
                ))}
                {depts.length === 0 && (
                  <p className="text-sm text-black/40 dark:text-white/40">
                    No departments in this faculty.
                  </p>
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
