import { auth, clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { currentStudent, tryAutoLinkStudentByEmail } from "@/lib/auth/context";
import { getStudentCourseBreakdown, getStudentGpaHistory } from "@/lib/results/query";
import { classificationLabel } from "@/lib/grading";
import { listDepartmentOptions, getLatestSessionSemester } from "@/lib/org/query";
import GpaTrendChart from "@/components/GpaTrendChart";
import InsightCard from "@/components/InsightCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { StudentClaimForm } from "@/components/StudentClaimForm";
import { StudentClaimStatus } from "@/components/StudentClaimStatus";

export default async function StudentDashboard() {
  await requireRole("student");
  const student = (await currentStudent()) ?? (await tryAutoLinkStudentByEmail());

  if (!student) {
    const { userId } = await auth();
    const client = await clerkClient();
    const user = userId ? await client.users.getUser(userId) : null;
    const claim = user?.publicMetadata?.studentClaimDetails ?? null;
    const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? "";

    if (claim) {
      return (
        <div className="mx-auto max-w-xl space-y-4">
          <PageHeader title="Welcome to Rezultal" subtitle="One more step before you see your results." />
          <StudentClaimStatus matricNo={claim.matricNo} name={claim.name} />
        </div>
      );
    }

    const [departments, { session }] = await Promise.all([
      listDepartmentOptions(db),
      getLatestSessionSemester(db),
    ]);

    return (
      <div className="mx-auto max-w-xl space-y-4">
        <PageHeader
          title="Welcome to Rezultal"
          subtitle="Your account isn't linked to a student record yet — claim it below and an admin will verify you."
        />
        <StudentClaimForm departments={departments} defaultSession={session} defaultEmail={email} />
      </div>
    );
  }

  const [history, courses] = await Promise.all([
    getStudentGpaHistory(db, student.id),
    getStudentCourseBreakdown(db, student.id),
  ]);
  const latest = history[history.length - 1];

  return (
    <div className="space-y-8">
      <PageHeader title={student.name} subtitle={student.matricNo} />

      {latest && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Tile label="Current GPA" value={latest.gpa.toFixed(2)} delay={0} />
          <Tile label="CGPA" value={latest.cgpa.toFixed(2)} delay={0.05} />
          <Tile label="Classification" value={classificationLabel(latest.cgpa)} delay={0.1} />
          <Tile label="Courses" value={String(courses.length)} delay={0.15} />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">GPA / CGPA trend</h2>
        <Card>
          <GpaTrendChart data={history} />
        </Card>
      </section>

      {latest && (
        <InsightCard scopeType="student" scopeId={student.id} session={latest.session} semester={latest.semester} canGenerate title="Your personal insight" />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Course breakdown</h2>
        {courses.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">No published results yet.</p>
        ) : (
          <div className="surface-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/5">
                <tr><th className="px-3 py-2">Course</th><th className="px-3 py-2">Session</th><th className="px-3 py-2">Semester</th><th className="px-3 py-2">Score</th><th className="px-3 py-2">Grade</th></tr>
              </thead>
              <tbody>
                {courses.map((c, i) => (
                  <tr key={i} className="border-t border-black/5 transition-colors hover:bg-black/[0.03] dark:border-white/10 dark:hover:bg-white/[0.03]">
                    <td className="px-3 py-2">{c.courseCode} — {c.courseTitle}</td>
                    <td className="px-3 py-2">{c.session}</td>
                    <td className="px-3 py-2 capitalize">{c.semester}</td>
                    <td className="px-3 py-2">{c.totalScore ?? "—"}</td>
                    <td className="px-3 py-2 font-medium">{c.grade ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, delay = 0 }: { label: string; value: string; delay?: number }) {
  return (
    <Card delay={delay} hover>
      <p className="text-xs uppercase tracking-wide text-black/50 dark:text-white/50">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </Card>
  );
}
