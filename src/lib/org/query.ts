import "server-only";
import { desc } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments } from "@/db/schema";

/** Most recent (session, semester) with any enrolment data, or a sane default. */
export async function getLatestSessionSemester(
  db: Db,
): Promise<{ session: string; semester: "first" | "second" }> {
  const row = await db.query.enrolments.findFirst({
    orderBy: [desc(enrolments.session), desc(enrolments.semester)],
  });
  if (row) return { session: row.session, semester: row.semester };
  const year = new Date().getFullYear();
  return { session: `${year}/${year + 1}`, semester: "first" };
}
