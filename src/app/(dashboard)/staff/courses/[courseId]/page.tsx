import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { requireRole } from "@/lib/roles";
import { currentStaff, staffTeaches } from "@/lib/auth/context";
import { getAggregate } from "@/lib/aggregation/query";
import UploadWizard from "@/components/UploadWizard";
import Gradebook from "@/components/Gradebook";
import PublishButton from "@/components/PublishButton";
import InsightCard from "@/components/InsightCard";
import GradeDistributionChart from "@/components/GradeDistributionChart";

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

  const staff = await currentStaff();
  if (!staff) redirect("/staff");

  const session = sp.session;
  const semester = sp.semester === "second" ? "second" : "first";
  if (!session) redirect("/staff");

  const teaches = await staffTeaches(staff.id, courseId, session, semester);
  if (!teaches) redirect("/staff");

  const course = await db.query.courses.findFirst({ where: eq(courses.id, courseId) });
  if (!course) redirect("/staff");

  const aggregate = await getAggregate(db, "course", courseId, session, semester);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">
          {course.code} — {course.title}
        </h1>
        <p className="text-black/60 dark:text-white/60">
          {session} · {semester === "first" ? "First" : "Second"} semester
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
        <InsightCard
          scopeType="course"
          scopeId={courseId}
          session={session}
          semester={semester}
          canGenerate
          title="Course insight"
        />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Spreadsheet upload</h2>
        <UploadWizard courseId={courseId} session={session} semester={semester} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Manual gradebook</h2>
        <Gradebook courseId={courseId} session={session} semester={semester} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Publish</h2>
        <PublishButton courseId={courseId} session={session} semester={semester} />
      </section>
    </div>
  );
}
