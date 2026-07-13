import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { requireRole } from "@/lib/roles";
import { currentStaff, staffAssigned } from "@/lib/auth/context";
import { getAggregate } from "@/lib/aggregation/query";
import { ScoreReturn } from "@/components/ScoreReturn";
import { Gradebook } from "@/components/Gradebook";
import { PublishButton } from "@/components/PublishButton";
import GradeDistributionChart from "@/components/GradeDistributionChart";
import InsightCard from "@/components/InsightCard";

export default async function CourseWorkspace({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ session?: string; semester?: string }>;
}) {
  await requireRole("staff");
  const { courseId } = await params;
  const sp = await searchParams;

  const me = await currentStaff();
  if (!me) redirect("/staff");
  const session = sp.session;
  const semester = sp.semester === "second" ? "second" : "first";
  if (!session) redirect("/staff");
  if (!(await staffAssigned(me.id, courseId, session, semester))) redirect("/staff");

  const [course] = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) redirect("/staff");

  const aggregate = await getAggregate(db, "course", courseId, session, semester);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">{course.code} — {course.title}</h1>
        <p className="text-black/60 dark:text-white/60">
          {session} · {semester === "first" ? "First" : "Second"} semester · {course.level}L
        </p>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
          <h3 className="mb-2 font-semibold">Grade distribution</h3>
          <GradeDistributionChart distribution={aggregate?.gradeDistribution ?? {}} />
          {aggregate && (
            <p className="mt-2 text-sm text-black/60 dark:text-white/60">
              Mean: {aggregate.meanScore ?? "—"} · Pass rate: {aggregate.passRate ?? "—"}%
            </p>
          )}
        </div>
        <InsightCard scopeType="course" scopeId={courseId} session={session} semester={semester} canGenerate title="Course insight" />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Score return</h2>
        <ScoreReturn courseId={courseId} session={session} semester={semester} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Gradebook</h2>
        <Gradebook courseId={courseId} session={session} semester={semester} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Publish</h2>
        <PublishButton courseId={courseId} session={session} semester={semester} />
      </section>
    </div>
  );
}
