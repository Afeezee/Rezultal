import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { currentStaff, listMyAssignments } from "@/lib/auth/context";
import { db } from "@/db";
import { enrolments, scores } from "@/db/schema";
import { listDepartmentOptions } from "@/lib/org/query";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { StaffRequestForm } from "@/components/StaffRequestForm";
import { StaffRequestStatus } from "@/components/StaffRequestStatus";

type OfferingStatus =
  | "awaiting_upload"
  | "upload_will_create"
  | "ready_to_publish"
  | "published";

export default async function StaffDashboard() {
  await requireRole("staff", "admin");
  const me = await currentStaff();

  if (!me) {
    const { userId } = await auth();
    const client = await clerkClient();
    const user = userId ? await client.users.getUser(userId) : null;
    const roleStatus = user?.publicMetadata?.roleStatus ?? null;
    const staffRequest = user?.publicMetadata?.staffRequest ?? null;

    if (roleStatus === "pending_staff" && staffRequest) {
      const departments = await listDepartmentOptions(db);
      const dept = departments.find((d) => d.id === staffRequest.departmentId);
      return (
        <div className="mx-auto max-w-lg space-y-4">
          <PageHeader title="Staff dashboard" subtitle="One more step before you can manage courses." />
          <StaffRequestStatus subrole={staffRequest.subrole} departmentLabel={dept?.label ?? "your department"} />
        </div>
      );
    }

    const departments = await listDepartmentOptions(db);
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <PageHeader
          title="Staff dashboard"
          subtitle="Your account isn't linked to a staff record yet — request access below."
        />
        {roleStatus === "rejected" && (
          <StaffRequestStatus subrole="lecturer" departmentLabel="" rejected />
        )}
        <StaffRequestForm departments={departments} />
      </div>
    );
  }

  const offerings = await listMyAssignments(me.id);
  const offeringsWithStatus = await Promise.all(
    offerings.map(async (o) => {
      const roster = await db
        .select({ id: enrolments.id })
        .from(enrolments)
        .where(
          and(
            eq(enrolments.courseId, o.courseId),
            eq(enrolments.session, o.session),
            eq(enrolments.semester, o.semester),
          ),
        );

      const rosterIds = roster.map((r) => r.id);
      const scoreRows = rosterIds.length
        ? await db
            .select({ status: scores.status })
            .from(scores)
            .where(inArray(scores.enrolmentId, rosterIds))
        : [];

      const published = scoreRows.filter((s) => s.status === "published").length;
      const validated = scoreRows.filter((s) => s.status === "validated").length;
      const status: OfferingStatus =
        published > 0
          ? "published"
          : validated > 0
            ? "ready_to_publish"
            : roster.length === 0
              ? "upload_will_create"
              : "awaiting_upload";

      return { ...o, roster: roster.length, published, validated, status };
    }),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your courses"
        subtitle={me.subrole === "hod" ? "Head of Department" : "Lecturer"}
        action={
          me.subrole === "hod" ? (
            <Link href="/staff/assignments">
              <Button variant="secondary">Assign lecturers</Button>
            </Link>
          ) : undefined
        }
      />

      <div className="surface space-y-1">
        <p className="font-medium">Result-processing workflow</p>
        <p className="text-sm text-black/60 dark:text-white/60">
          Open an assigned course, upload the filled result template, review the
          computed totals and grades, then publish. Once published, students see
          the result on their dashboard and course analytics/insights update.
        </p>
      </div>

      {offerings.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          You have no course assignments yet. Your HOD assigns lecturers to
          cohort-course sheets.
        </p>
      ) : (
        <div className="surface-table overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-black/5 text-left dark:bg-white/5">
              <tr>
                <th className="px-3 py-2">Course</th>
                <th className="px-3 py-2">Offering</th>
                <th className="px-3 py-2">Roster / progress</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {offeringsWithStatus.map((o) => (
                <tr key={o.assignmentId} className="border-t border-black/5 dark:border-white/10">
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{o.code}</p>
                    <p className="text-black/60 dark:text-white/60">{o.title}</p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-black/60 dark:text-white/60">
                    {o.session} · {o.semester === "first" ? "First" : "Second"} · {o.level}L
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill status={o.status} />
                      <span className="text-xs text-black/50 dark:text-white/50">
                        {o.roster > 0
                          ? `${o.roster} student(s) · ${o.published} published · ${o.validated} validated`
                          : "No roster yet — upload can create students from the template"}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/staff/courses/${o.courseId}?session=${encodeURIComponent(o.session)}&semester=${o.semester}`}
                      className="btn-primary inline-flex"
                    >
                      {o.status === "published"
                        ? "View analytics"
                        : o.status === "ready_to_publish"
                          ? "Review / publish"
                          : "Upload results"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatusPill({
  status,
}: {
  status: OfferingStatus;
}) {
  const map = {
    awaiting_upload: {
      label: "Awaiting upload",
      className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    },
    upload_will_create: {
      label: "Upload will create roster",
      className: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
    },
    ready_to_publish: {
      label: "Validated, not published",
      className: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
    },
    published: {
      label: "Published",
      className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    },
  } as const;

  const item = map[status];
  return (
    <span className={`rounded-full px-2 py-1 text-xs font-medium ${item.className}`}>
      {item.label}
    </span>
  );
}
