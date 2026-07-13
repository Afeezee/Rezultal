import { redirect } from "next/navigation";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { getAggregate, getDepartment } from "@/lib/aggregation/query";
import { adminCanAccessCollege } from "@/lib/auth/context";
import GradeDistributionChart from "@/components/GradeDistributionChart";
import InsightCard from "@/components/InsightCard";
import AtRiskList from "@/components/AtRiskList";
import { PageHeader } from "@/components/ui/PageHeader";

export default async function DepartmentDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ session?: string; semester?: string }>;
}) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const session = sp.session;
  const semester = sp.semester === "second" ? "second" : "first";
  if (!session) redirect("/admin");

  const dept = await getDepartment(db, id);
  if (!dept) redirect("/admin");
  if (!(await adminCanAccessCollege(dept.collegeId))) redirect("/admin");

  const aggregate = await getAggregate(db, "department", id, session, semester);

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${dept.code} — ${dept.name}`}
        subtitle={`${session} · ${semester === "first" ? "First" : "Second"} semester`}
      />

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
        <InsightCard scopeType="department" scopeId={id} session={session} semester={semester} canGenerate title="Department insight" />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">At-risk students</h2>
        <AtRiskList departmentId={id} session={session} semester={semester} />
      </section>
    </div>
  );
}
