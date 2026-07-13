import { eq } from "drizzle-orm";
import { clerkClient } from "@clerk/nextjs/server";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { colleges, departments, staff, students } from "@/db/schema";
import { UserRow, type CollegeOption, type DeptOption, type UserItem } from "./UserRow";

export default async function AdminUsersPage() {
  await requireRole("admin");
  const client = await clerkClient();

  const [{ data: clerkUsers }, staffRows, studentRows, deptRows, collegeRows] = await Promise.all([
    client.users.getUserList({ limit: 200, orderBy: "-created_at" }),
    db.select().from(staff),
    db.select().from(students),
    db.select({ id: departments.id, code: departments.code, name: departments.name, collegeCode: colleges.code })
      .from(departments).innerJoin(colleges, eq(colleges.id, departments.collegeId)),
    db.select().from(colleges),
  ]);

  const staffBy = new Map(staffRows.map((s) => [s.clerkUserId, s]));
  const studentBy = new Map(studentRows.filter((s) => s.clerkUserId).map((s) => [s.clerkUserId!, s]));
  const deptName = new Map(deptRows.map((d) => [d.id, `${d.collegeCode}·${d.code} ${d.name}`]));

  const users: UserItem[] = clerkUsers.map((u) => {
    const s = staffBy.get(u.id);
    const st = studentBy.get(u.id);
    return {
      clerkUserId: u.id,
      name: [u.firstName, u.lastName].filter(Boolean).join(" ") || "—",
      email: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "—",
      role: u.publicMetadata?.role ?? null,
      staffDepartment: s ? deptName.get(s.departmentId) ?? null : null,
      staffSubrole: s?.subrole ?? null,
      studentMatric: st?.matricNo ?? null,
    };
  });

  const departmentOptions: DeptOption[] = deptRows.map((d) => ({ id: d.id, label: `${d.collegeCode}·${d.code} — ${d.name}` }));
  const collegeOptions: CollegeOption[] = collegeRows.map((c) => ({ id: c.id, label: `${c.code} — ${c.name}` }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">User management</h1>
        <p className="text-black/60 dark:text-white/60">
          Set roles. Students auto-link on sign-up from imported records; use
          this to grant staff (lecturer/HOD) or admin access.
        </p>
      </div>
      <div className="space-y-3">
        {users.map((u) => (
          <UserRow key={u.clerkUserId} user={u} departments={departmentOptions} colleges={collegeOptions} />
        ))}
      </div>
    </div>
  );
}
