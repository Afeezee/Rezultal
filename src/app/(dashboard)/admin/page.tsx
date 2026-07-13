import Link from "next/link";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { getLatestSessionSemester } from "@/lib/org/query";
import { currentOfficerCollege } from "@/lib/auth/context";
import { getAggregate, listColleges, listDepartmentSummaries } from "@/lib/aggregation/query";
import { UNIVERSITY_SCOPE_ID } from "@/db/schema/analytics";
import InsightCard from "@/components/InsightCard";

export default async function AdminOverview() {
  await requireRole("admin");
  const { session, semester } = await getLatestSessionSemester(db);
  const officerCollege = await currentOfficerCollege();

  const colleges = await listColleges(db);
  const visibleColleges = officerCollege ? colleges.filter((c) => c.id === officerCollege) : colleges;
  const departments = await listDepartmentSummaries(db, session, semester, officerCollege ?? undefined);
  const uni = officerCollege ? null : await getAggregate(db, "university", UNIVERSITY_SCOPE_ID, session, semester);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Admin overview</h1>
          <p className="text-black/60 dark:text-white/60">
            {session} · {semester === "first" ? "First" : "Second"} semester
          </p>
        </div>
      </div>

      {uni && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">University-wide</h3>
            <p className="mt-1 text-sm">Mean: <strong>{uni.meanScore ?? "—"}</strong> · Pass rate: <strong>{uni.passRate ?? "—"}%</strong></p>
          </div>
          <InsightCard scopeType="university" scopeId={UNIVERSITY_SCOPE_ID} session={session} semester={semester} canGenerate title="University insight" />
        </section>
      )}

      {visibleColleges.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          No colleges configured yet. Run <code>npm run db:seed-config</code>, then import a workbook.
        </p>
      ) : (
        visibleColleges.map((col) => {
          const depts = departments.filter((d) => d.collegeId === col.id);
          return (
            <section key={col.id} className="space-y-3">
              <h2 className="text-lg font-medium">{col.name} <span className="text-black/40 dark:text-white/40">({col.code})</span></h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {depts.map((d) => (
                  <Link
                    key={d.id}
                    href={`/admin/departments/${d.id}?session=${encodeURIComponent(session)}&semester=${semester}`}
                    className="rounded-lg border border-black/10 p-4 hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                  >
                    <p className="font-semibold">{d.code} — {d.name}</p>
                    <p className="mt-1 text-sm text-black/60 dark:text-white/60">
                      Mean: {d.meanScore ?? "—"} · Pass rate: {d.passRate ?? "—"}%
                    </p>
                  </Link>
                ))}
                {depts.length === 0 && <p className="text-sm text-black/40 dark:text-white/40">No departments.</p>}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
