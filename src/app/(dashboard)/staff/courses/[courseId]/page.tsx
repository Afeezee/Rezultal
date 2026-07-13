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
import { PageHeader } from "@/components/ui/PageHeader";

export default async function CourseWorkspace({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ session?: string; semester?: string }>;
}) {
  await requireRole("staff", "admin");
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
      <PageHeader
        title={`${course.code} — ${course.title}`}
        subtitle={`${session} · ${semester === "first" ? "First" : "Second"} semester · ${course.level}L`}
      />

      <div className="surface space-y-1">
        <p className="font-medium">How to process this course</p>
        <p className="text-sm text-black/60 dark:text-white/60">
          1. Upload the filled course sheet in the institutional template.
          Rezultal recomputes totals and grades for review. 2. Commit the
          validated scores. 3. Publish the course to update analytics and make
          the result visible to students.
        </p>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="surface">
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
