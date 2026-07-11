import { auth, clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { currentStudent, tryAutoLinkStudentByEmail } from "@/lib/auth/context";
import { getStudentCourseBreakdown, getStudentGpaHistory } from "@/lib/results/query";
import { classificationLabel } from "@/lib/grading";
import GpaTrendChart from "@/components/GpaTrendChart";
import InsightCard from "@/components/InsightCard";
import { StaffAccessRequest } from "./StaffAccessRequest";
import { MatricClaim } from "./MatricClaim";

export default async function StudentDashboard() {
  await requireRole("student");
  // Zero-friction path: if a student record carries this account's email,
  // link it silently and go straight to the dashboard.
  const student = (await currentStudent()) ?? (await tryAutoLinkStudentByEmail());

  if (!student) {
    // No linked record yet. Primary path: claim your matric number below
    // (instant if the email on record matches, admin-verified otherwise).
    // Secondary, dismissible: request staff access if you're not a student.
    const { userId } = await auth();
    let roleStatus: "pending_staff" | "rejected" | null = null;
    let matricClaim: string | null = null;
    if (userId) {
      const client = await clerkClient();
      const user = await client.users.getUser(userId);
      const s = user.publicMetadata?.roleStatus;
      if (s === "pending_staff" || s === "rejected") roleStatus = s;
      matricClaim = user.publicMetadata?.matricClaim ?? null;
    }

    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Welcome to Rezultal</h1>
          <p className="mt-1 text-black/60 dark:text-white/60">
            Link your student record to see your results, GPA history, and
            personal insights.
          </p>
        </div>
        <MatricClaim pendingClaim={matricClaim} />
        <StaffAccessRequest status={roleStatus} />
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
      <div>
        <h1 className="text-2xl font-semibold">Welcome back</h1>
        <p className="text-black/60 dark:text-white/60">{student.matricNo}</p>
      </div>

      {latest && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatTile label="Current GPA" value={latest.gpa.toFixed(2)} />
          <StatTile label="CGPA" value={latest.cgpa.toFixed(2)} />
          <StatTile label="Classification" value={classificationLabel(latest.cgpa)} />
          <StatTile label="Courses (published)" value={String(courses.length)} />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">GPA / CGPA trend</h2>
        <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
          <GpaTrendChart data={history} />
        </div>
      </section>

      {latest && (
        <InsightCard
          scopeType="student"
          scopeId={student.id}
          session={latest.session}
          semester={latest.semester}
          canGenerate
          title="Your personal insight"
        />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Course breakdown</h2>
        {courses.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">
            No published results yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/5">
                <tr>
                  <th className="px-3 py-2">Course</th>
                  <th className="px-3 py-2">Session</th>
                  <th className="px-3 py-2">Semester</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2">Grade</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c, i) => (
                  <tr key={i} className="border-t border-black/5 dark:border-white/10">
                    <td className="px-3 py-2">
                      {c.courseCode} — {c.courseTitle}
                    </td>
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

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <p className="text-xs uppercase tracking-wide text-black/50 dark:text-white/50">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
