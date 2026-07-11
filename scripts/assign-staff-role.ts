import { config } from "dotenv";

config({ path: [".env.local", ".env"] });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db";

/**
 * Promote an already-signed-up Clerk user to staff (lecturer or HOD) in a
 * given department: sets Clerk publicMetadata.role = "staff" and
 * upserts/links their `staff` DB record.
 *
 * Usage: tsx scripts/assign-staff-role.ts <email> <department-name> <lecturer|hod>
 */
async function main() {
  const [email, departmentName, subrole] = process.argv.slice(2);
  if (!email || !departmentName || !["lecturer", "hod"].includes(subrole ?? "")) {
    console.error(
      "Usage: tsx scripts/assign-staff-role.ts <email> <department-name> <lecturer|hod>",
    );
    process.exit(1);
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey || secretKey.includes("...")) {
    console.error("✗ CLERK_SECRET_KEY is unset or a placeholder in .env.local");
    process.exit(1);
  }

  const findRes = await fetch(
    `https://api.clerk.com/v1/users?email_address[]=${encodeURIComponent(email)}`,
    { headers: { Authorization: `Bearer ${secretKey}` } },
  );
  if (!findRes.ok) {
    console.error(`✗ Clerk API ${findRes.status}:`, await findRes.text());
    process.exit(1);
  }
  const users = (await findRes.json()) as { id: string }[];
  if (users.length === 0) {
    console.error(`✗ No Clerk user found with email ${email}`);
    process.exit(1);
  }
  const clerkUserId = users[0].id;

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not set");
  const sql = neon(url);
  const db = drizzle(sql, { schema }) as unknown as Db;

  const department = await db.query.departments.findFirst({
    where: eq(schema.departments.name, departmentName),
  });
  if (!department) {
    console.error(`✗ No department named "${departmentName}" found`);
    process.exit(1);
  }

  const existing = await db.query.staff.findFirst({
    where: eq(schema.staff.clerkUserId, clerkUserId),
  });
  if (existing) {
    await db
      .update(schema.staff)
      .set({ departmentId: department.id, role: subrole as "lecturer" | "hod" })
      .where(eq(schema.staff.id, existing.id));
    console.log(`✓ Updated existing staff record for ${email} → ${departmentName} (${subrole})`);
  } else {
    await db.insert(schema.staff).values({
      clerkUserId,
      departmentId: department.id,
      role: subrole as "lecturer" | "hod",
    });
    console.log(`✓ Created staff record for ${email} → ${departmentName} (${subrole})`);
  }

  const patchRes = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}/metadata`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ public_metadata: { role: "staff" } }),
  });
  if (!patchRes.ok) {
    console.error(`✗ Clerk API ${patchRes.status}:`, await patchRes.text());
    process.exit(1);
  }

  await db.insert(schema.auditLog).values({
    actorClerkUserId: "system:script",
    action: "role.approved",
    targetType: "user",
    targetId: clerkUserId,
    metadata: { email, departmentName, subrole, via: "assign-staff-role.ts" },
  });

  console.log(`✓ Set publicMetadata.role = "staff" for ${email} (user id: ${clerkUserId})`);
  console.log("  Sign out and back in (or wait for the session to refresh) for the new role claim to take effect.");
}

main().catch((e) => {
  console.error("✗ failed:", e.message);
  process.exit(1);
});
