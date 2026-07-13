import Link from "next/link";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { getLatestSessionSemester } from "@/lib/org/query";
import { currentOfficerCollege, currentStaff, listMyAssignments } from "@/lib/auth/context";
import { getAggregate, listColleges, listDepartmentSummaries } from "@/lib/aggregation/query";
import { UNIVERSITY_SCOPE_ID } from "@/db/schema/analytics";
import InsightCard from "@/components/InsightCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export default async function AdminOverview() {
  await requireRole("admin");
  const { session, semester } = await getLatestSessionSemester(db);
  const officerCollege = await currentOfficerCollege();
  const staff = await currentStaff();

  const colleges = await listColleges(db);
  const visibleColleges = officerCollege ? colleges.filter((c) => c.id === officerCollege) : colleges;
  const departments = await listDepartmentSummaries(db, session, semester, officerCollege ?? undefined);
  const uni = officerCollege ? null : await getAggregate(db, "university", UNIVERSITY_SCOPE_ID, session, semester);
  const myAssignments = staff ? await listMyAssignments(staff.id) : [];

  return (
    <div className="space-y-8">
      <PageHeader title="Admin overview" subtitle={`${session} · ${semester === "first" ? "First" : "Second"} semester`} />

      {staff && (
        <section className="surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium">Your lecturer workspace</h2>
              <p className="text-sm text-black/60 dark:text-white/60">
                You also have staff access{staff.subrole === "hod" ? " as an HOD" : " as a lecturer"}. Open your assigned courses to upload templates, review computed scores, publish results, and update student dashboards.
              </p>
            </div>
            <Link href="/staff">
              <Button>Open staff courses</Button>
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-black/5 px-2 py-1 dark:bg-white/10">
              {myAssignments.length} assigned course(s)
            </span>
            {myAssignments.slice(0, 3).map((a) => (
              <span key={a.assignmentId} className="rounded-full bg-black/5 px-2 py-1 dark:bg-white/10">
                {a.code} · {a.session}
              </span>
            ))}
            {myAssignments.length === 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                No course assignments yet
              </span>
            )}
          </div>
        </section>
      )}

      {uni && (
        <section className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">University-wide</h3>
            <p className="mt-1 text-sm">Mean: <strong>{uni.meanScore ?? "—"}</strong> · Pass rate: <strong>{uni.passRate ?? "—"}%</strong></p>
          </Card>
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
                {depts.map((d, i) => (
                  <Link key={d.id} href={`/admin/departments/${d.id}?session=${encodeURIComponent(session)}&semester=${semester}`}>
                    <Card hover delay={i * 0.04}>
                      <p className="font-semibold">{d.code} — {d.name}</p>
                      <p className="mt-1 text-sm text-black/60 dark:text-white/60">
                        Mean: {d.meanScore ?? "—"} · Pass rate: {d.passRate ?? "—"}%
                      </p>
                    </Card>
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
