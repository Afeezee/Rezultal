import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { currentStudent, tryAutoLinkStudentByEmail } from "@/lib/auth/context";
import { getStudentCourseBreakdown, getStudentGpaHistory } from "@/lib/results/query";
import { classificationLabel } from "@/lib/grading";
import GpaTrendChart from "@/components/GpaTrendChart";
import InsightCard from "@/components/InsightCard";

export default async function StudentDashboard() {
  await requireRole("student");
  const student = (await currentStudent()) ?? (await tryAutoLinkStudentByEmail());

  if (!student) {
    return (
      <div className="mx-auto max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold">Welcome to Rezultal</h1>
        <p className="text-black/60 dark:text-white/60">
          Your account isn&apos;t linked to a student record yet. Once your
          college&apos;s semester workbook is imported, signing in with your
          university email links you automatically. If it doesn&apos;t, contact
          the registry with your matric number.
        </p>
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
        <h1 className="text-2xl font-semibold">{student.name}</h1>
        <p className="text-black/60 dark:text-white/60 font-mono text-sm">{student.matricNo}</p>
      </div>

      {latest && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Tile label="Current GPA" value={latest.gpa.toFixed(2)} />
          <Tile label="CGPA" value={latest.cgpa.toFixed(2)} />
          <Tile label="Classification" value={classificationLabel(latest.cgpa)} />
          <Tile label="Courses" value={String(courses.length)} />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">GPA / CGPA trend</h2>
        <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
          <GpaTrendChart data={history} />
        </div>
      </section>

      {latest && (
        <InsightCard scopeType="student" scopeId={student.id} session={latest.session} semester={latest.semester} canGenerate title="Your personal insight" />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Course breakdown</h2>
        {courses.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">No published results yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/5">
                <tr><th className="px-3 py-2">Course</th><th className="px-3 py-2">Session</th><th className="px-3 py-2">Semester</th><th className="px-3 py-2">Score</th><th className="px-3 py-2">Grade</th></tr>
              </thead>
              <tbody>
                {courses.map((c, i) => (
                  <tr key={i} className="border-t border-black/5 dark:border-white/10">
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

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <p className="text-xs uppercase tracking-wide text-black/50 dark:text-white/50">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
