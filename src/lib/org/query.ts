import "server-only";
import { desc } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments } from "@/db/schema";

/** Most recent (session, semester) with any enrolment, or a sane default. */
export async function getLatestSessionSemester(
  db: Db,
): Promise<{ session: string; semester: "first" | "second" }> {
  const [row] = await db
    .select({ session: enrolments.session, semester: enrolments.semester })
    .from(enrolments)
    .orderBy(desc(enrolments.session), desc(enrolments.semester))
    .limit(1);
  if (row) return { session: row.session, semester: row.semester };
  const y = new Date().getFullYear();
  return { session: `${y}/${y + 1}`, semester: "first" };
}
