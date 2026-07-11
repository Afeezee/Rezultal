import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { departments } from "@/db/schema";
import { UserRow, type DepartmentOption, type UserListItem } from "./UserRow";

export default async function AdminUsersPage() {
  await requireRole("admin");

  const client = await clerkClient();
  const [{ data: clerkUsers }, staffRows, studentRows, departmentRows] =
    await Promise.all([
      client.users.getUserList({ limit: 200, orderBy: "-created_at" }),
      db.query.staff.findMany(),
      db.query.students.findMany(),
      db
        .select({ id: departments.id, name: departments.name })
        .from(departments),
    ]);

  const staffByClerkId = new Map(staffRows.map((s) => [s.clerkUserId, s]));
  const studentByClerkId = new Map(studentRows.map((s) => [s.clerkUserId, s]));
  const departmentNameById = new Map(departmentRows.map((d) => [d.id, d.name]));

  const users: UserListItem[] = clerkUsers.map((u) => {
    const staffRow = staffByClerkId.get(u.id);
    const studentRow = studentByClerkId.get(u.id);
    return {
      clerkUserId: u.id,
      name: [u.firstName, u.lastName].filter(Boolean).join(" ") || "—",
      email: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "—",
      role: u.publicMetadata?.role ?? null,
      roleStatus: u.publicMetadata?.roleStatus ?? null,
      matricClaim: u.publicMetadata?.matricClaim ?? null,
      staffDepartment: staffRow ? departmentNameById.get(staffRow.departmentId) ?? null : null,
      staffSubrole: staffRow?.role ?? null,
      studentMatric: studentRow?.matricNo ?? null,
    };
  });

  const departmentOptions: DepartmentOption[] = departmentRows;

  const needsAttention = (u: UserListItem) =>
    (u.roleStatus === "pending_staff" && u.role !== "staff") ||
    (!!u.matricClaim && !u.studentMatric);
  const pending = users.filter(needsAttention);
  const others = users.filter((u) => !needsAttention(u));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">User management</h1>
        <p className="text-black/60 dark:text-white/60">
          Approve staff access requests and change anyone&apos;s role.
        </p>
      </div>

      {pending.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">
            Needs attention
            <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              {pending.length}
            </span>
          </h2>
          <div className="space-y-3">
            {pending.map((u) => (
              <UserRow key={u.clerkUserId} user={u} departments={departmentOptions} />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">All users</h2>
        <div className="space-y-3">
          {others.map((u) => (
            <UserRow key={u.clerkUserId} user={u} departments={departmentOptions} />
          ))}
        </div>
      </section>
    </div>
  );
}
