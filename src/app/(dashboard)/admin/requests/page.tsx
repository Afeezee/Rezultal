import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { colleges, collegeOfficers } from "@/db/schema";
import { listDepartmentOptions } from "@/lib/org/query";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ClaimsList,
  StaffRequestsList,
  CollegeOfficersPanel,
  type ClaimItem,
  type StaffRequestItem,
  type UserOption,
  type CollegeOfficerRow,
} from "./RequestsClient";

export default async function AdminRequestsPage() {
  await requireRole("admin");
  const client = await clerkClient();

  const [{ data: clerkUsers }, departments, collegeRows, officerRows] = await Promise.all([
    client.users.getUserList({ limit: 200, orderBy: "-created_at" }),
    listDepartmentOptions(db),
    db.select().from(colleges).orderBy(colleges.code),
    db.select().from(collegeOfficers),
  ]);

  const nameOf = (u: (typeof clerkUsers)[number]) =>
    [u.firstName, u.lastName].filter(Boolean).join(" ") ||
    u.primaryEmailAddress?.emailAddress ||
    u.emailAddresses[0]?.emailAddress ||
    u.id.slice(0, 12);

  const claims: ClaimItem[] = clerkUsers
    .filter((u) => u.publicMetadata?.studentClaimDetails)
    .map((u) => {
      const c = u.publicMetadata.studentClaimDetails!;
      const dept = departments.find((d) => d.id === c.departmentId);
      return {
        clerkUserId: u.id,
        name: nameOf(u),
        email: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "—",
        matricNo: c.matricNo,
        claimedName: c.name,
        departmentLabel: dept?.label ?? c.departmentId,
        level: c.level,
        session: c.session,
      };
    });

  const staffRequests: StaffRequestItem[] = clerkUsers
    .filter((u) => u.publicMetadata?.roleStatus === "pending_staff" && u.publicMetadata?.staffRequest)
    .map((u) => {
      const r = u.publicMetadata.staffRequest!;
      const dept = departments.find((d) => d.id === r.departmentId);
      return {
        clerkUserId: u.id,
        name: nameOf(u),
        email: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "—",
        departmentLabel: dept?.label ?? r.departmentId,
        subrole: r.subrole,
        note: r.note ?? null,
      };
    });

  const userOptions: UserOption[] = clerkUsers.map((u) => ({
    clerkUserId: u.id,
    label: `${nameOf(u)} — ${u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? u.id.slice(0, 8)}`,
  }));

  const officerNameByCollege = new Map(
    officerRows.map((o) => [o.collegeId, clerkUsers.find((u) => u.id === o.clerkUserId)]),
  );
  const collegeOfficerRows: CollegeOfficerRow[] = collegeRows.map((c) => {
    const officer = officerNameByCollege.get(c.id);
    return {
      collegeId: c.id,
      label: `${c.code} — ${c.name}`,
      currentOfficerId: officer?.id ?? null,
      currentOfficerLabel: officer ? nameOf(officer) : null,
    };
  });

  return (
    <div className="space-y-10">
      <PageHeader
        title="Requests & role setup"
        subtitle="Approve student account claims, staff-access requests, and assign college officers."
      />

      <section className="space-y-3">
        <h2 className="text-lg font-medium">
          Pending student claims {claims.length > 0 && <span className="text-black/40 dark:text-white/40">({claims.length})</span>}
        </h2>
        {claims.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">No pending claims.</p>
        ) : (
          <ClaimsList items={claims} />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">
          Pending staff requests {staffRequests.length > 0 && <span className="text-black/40 dark:text-white/40">({staffRequests.length})</span>}
        </h2>
        {staffRequests.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">No pending requests.</p>
        ) : (
          <StaffRequestsList items={staffRequests} />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">College officers</h2>
        <p className="text-sm text-black/60 dark:text-white/60">
          Each college may have one officer scoped only to its own data (RLS-enforced).
          Assigning one here also grants them the admin role.
        </p>
        <CollegeOfficersPanel colleges={collegeOfficerRows} users={userOptions} />
      </section>
    </div>
  );
}
