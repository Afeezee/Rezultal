import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";

config({ path: [".env.local", ".env"] });

/**
 * Provision a demo lecturer+HOD:
 *  - finds (or creates) the Clerk user for the given email via the Backend API
 *  - sets publicMetadata.role = "staff" (clearing any pending request flag)
 *  - upserts a `staff` row as HOD of Computer Science
 *  - assigns them to teach CSC101 in all seeded offerings (co-teaching with
 *    the seed lecturer), including the open 2024/2025 first semester so the
 *    upload/gradebook flow can be exercised live
 *
 * Usage: tsx scripts/provision-demo-staff.ts [email]
 * Default email: olagunjuafeez@pg-student.oauife.edu.ng
 */

const CLERK_API = "https://api.clerk.com/v1";

interface ClerkUser {
  id: string;
  email_addresses: { email_address: string }[];
  public_metadata: Record<string, unknown>;
}

async function clerkFetch(path: string, init?: RequestInit): Promise<Response> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey || secretKey.includes("...")) {
    throw new Error("CLERK_SECRET_KEY is unset or a placeholder in .env.local");
  }
  return fetch(`${CLERK_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
}

async function findOrCreateClerkUser(email: string): Promise<ClerkUser> {
  const findRes = await clerkFetch(`/users?email_address[]=${encodeURIComponent(email)}`);
  if (!findRes.ok) throw new Error(`Clerk find ${findRes.status}: ${await findRes.text()}`);
  const found = (await findRes.json()) as ClerkUser[];
  if (found.length > 0) {
    console.log(`✓ Clerk user exists: ${found[0].id}`);
    return found[0];
  }

  const createRes = await clerkFetch("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [email],
      first_name: "Demo",
      last_name: "Lecturer",
      skip_password_requirement: true,
    }),
  });
  if (!createRes.ok) throw new Error(`Clerk create ${createRes.status}: ${await createRes.text()}`);
  const created = (await createRes.json()) as ClerkUser;
  console.log(`✓ Created Clerk user: ${created.id} (sign in via email code)`);
  return created;
}

async function main() {
  const email = process.argv[2] ?? "olagunjuafeez@pg-student.oauife.edu.ng";
  const sql = neon(process.env.DATABASE_URL!);
  const db = drizzle(sql, { schema });

  // 1. Clerk user + staff role.
  const user = await findOrCreateClerkUser(email);
  const patchRes = await clerkFetch(`/users/${user.id}/metadata`, {
    method: "PATCH",
    body: JSON.stringify({ public_metadata: { role: "staff", roleStatus: null } }),
  });
  if (!patchRes.ok) throw new Error(`Clerk metadata ${patchRes.status}: ${await patchRes.text()}`);
  console.log(`✓ publicMetadata.role = "staff" for ${email}`);

  // 2. Staff row: HOD of Computer Science.
  const dept = await db.query.departments.findFirst({
    where: eq(schema.departments.name, "Computer Science"),
  });
  if (!dept) throw new Error("Computer Science department not found — run `npm run db:seed` first");

  const existingStaff = await db.query.staff.findFirst({
    where: eq(schema.staff.clerkUserId, user.id),
  });
  let staffId: string;
  if (existingStaff) {
    await db
      .update(schema.staff)
      .set({ departmentId: dept.id, role: "hod" })
      .where(eq(schema.staff.id, existingStaff.id));
    staffId = existingStaff.id;
    console.log(`✓ Updated staff row ${staffId} → HOD of ${dept.name}`);
  } else {
    const [row] = await db
      .insert(schema.staff)
      .values({ clerkUserId: user.id, departmentId: dept.id, role: "hod" })
      .returning({ id: schema.staff.id });
    staffId = row.id;
    console.log(`✓ Created staff row ${staffId} → HOD of ${dept.name}`);
  }

  // 3. Teaching assignments for CSC101 (all offerings, incl. the open one).
  const course = await db.query.courses.findFirst({
    where: eq(schema.courses.code, "CSC101"),
  });
  if (!course) throw new Error("CSC101 not found — run `npm run db:seed` first");

  const offerings: { session: string; semester: "first" | "second" }[] = [
    { session: "2023/2024", semester: "first" },
    { session: "2023/2024", semester: "second" },
    { session: "2024/2025", semester: "first" },
  ];
  for (const o of offerings) {
    const exists = await db.query.teachingAssignments.findFirst({
      where: and(
        eq(schema.teachingAssignments.staffId, staffId),
        eq(schema.teachingAssignments.courseId, course.id),
        eq(schema.teachingAssignments.session, o.session),
        eq(schema.teachingAssignments.semester, o.semester),
      ),
    });
    if (!exists) {
      await db.insert(schema.teachingAssignments).values({
        staffId,
        courseId: course.id,
        session: o.session,
        semester: o.semester,
      });
    }
  }
  console.log(`✓ Teaching assignments for CSC101: ${offerings.map((o) => `${o.session} ${o.semester}`).join(", ")}`);

  // 4. Audit trail.
  await db.insert(schema.auditLog).values({
    actorClerkUserId: "system:provision-demo-staff",
    action: "role.changed",
    targetType: "user",
    targetId: user.id,
    metadata: { email, newRole: "staff", subrole: "hod", departmentId: dept.id },
  });

  console.log(`\n✓ ${email} is now a lecturer + HOD of ${dept.name}.`);
  console.log("  Sign out/in (or wait ~60s for token refresh) to see the staff dashboard.");
}

main().catch((e) => {
  console.error("✗ failed:", e.message);
  process.exit(1);
});
