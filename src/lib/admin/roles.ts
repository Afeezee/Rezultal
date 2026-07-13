import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { staff } from "@/db/schema";

export type Subrole = "lecturer" | "hod";

/** Create or update a staff record for a Clerk user (idempotent). */
export async function upsertStaffRecord(
  clerkUserId: string,
  departmentId: string,
  subrole: Subrole,
) {
  const [existing] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(eq(staff.clerkUserId, clerkUserId))
    .limit(1);
  if (existing) {
    await db.update(staff).set({ departmentId, subrole }).where(eq(staff.id, existing.id));
    return existing.id;
  }
  const [row] = await db.insert(staff).values({ clerkUserId, departmentId, subrole }).returning({ id: staff.id });
  return row.id;
}
