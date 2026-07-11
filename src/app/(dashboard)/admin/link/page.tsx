import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { departments, staff } from "@/db/schema";
import { eq } from "drizzle-orm";
import { LinkStaffForm, LinkStudentForm } from "./LinkForms";

export default async function LinkAccountPage() {
  await requireRole("admin");

  const [staffRows, studentRows] = await Promise.all([
    db
      .select({
        id: staff.id,
        role: staff.role,
        clerkUserId: staff.clerkUserId,
        department: departments.name,
      })
      .from(staff)
      .innerJoin(departments, eq(departments.id, staff.departmentId)),
    db.query.students.findMany({ limit: 50 }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Link Clerk accounts</h1>
        <p className="text-black/60 dark:text-white/60">
          Connect a signed-up Clerk user to their student or staff record. Find
          the Clerk user ID in the Clerk dashboard → Users.
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Link a student</h2>
        <LinkStudentForm />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Link a staff member</h2>
        <LinkStaffForm />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Staff reference</h2>
        <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
          <table className="w-full text-xs">
            <thead className="bg-black/5 text-left dark:bg-white/5">
              <tr>
                <th className="px-2 py-1.5">Staff ID</th>
                <th className="px-2 py-1.5">Department</th>
                <th className="px-2 py-1.5">Role</th>
                <th className="px-2 py-1.5">Linked Clerk ID</th>
              </tr>
            </thead>
            <tbody>
              {staffRows.map((s) => (
                <tr key={s.id} className="border-t border-black/5 dark:border-white/10">
                  <td className="px-2 py-1.5 font-mono">{s.id}</td>
                  <td className="px-2 py-1.5">{s.department}</td>
                  <td className="px-2 py-1.5 capitalize">{s.role}</td>
                  <td className="px-2 py-1.5">{s.clerkUserId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Student reference (first 50)</h2>
        <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
          <table className="w-full text-xs">
            <thead className="bg-black/5 text-left dark:bg-white/5">
              <tr>
                <th className="px-2 py-1.5">Matric No.</th>
                <th className="px-2 py-1.5">Linked Clerk ID</th>
              </tr>
            </thead>
            <tbody>
              {studentRows.map((s) => (
                <tr key={s.id} className="border-t border-black/5 dark:border-white/10">
                  <td className="px-2 py-1.5">{s.matricNo}</td>
                  <td className="px-2 py-1.5">{s.clerkUserId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
