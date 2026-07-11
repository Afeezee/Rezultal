import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { courses, staff, students, teachingAssignments } from "@/db/schema";
import { getRole } from "@/lib/roles";

/**
 * Server-side authorization context.
 *
 * NOTE: until Neon Authorize is enabled, per-user requests can't go through the
 * RLS-scoped client, so these helpers use the owner client and enforce access
 * IN CODE (verify the staff teaches the course, the student owns the data,
 * etc.). Once Neon Authorize is live, reads should move to getScopedDb() so
 * Postgres RLS is the authoritative backstop. The RLS policies are already in
 * place and tested.
 */

export async function currentStaff() {
  const { userId } = await auth();
  if (!userId) return null;
  const row = await db.query.staff.findFirst({
    where: eq(staff.clerkUserId, userId),
  });
  return row ?? null;
}

export async function currentStudent() {
  const { userId } = await auth();
  if (!userId) return null;
  const row = await db.query.students.findFirst({
    where: eq(students.clerkUserId, userId),
  });
  return row ?? null;
}

/**
 * Verified zero-friction linking: if an unlinked student record carries an
 * email matching the signed-in account, link it automatically. Returns the
 * linked row, or null if no match. Never overwrites a record already linked
 * to a real Clerk account (`user_…`); seed placeholders don't count.
 */
export async function tryAutoLinkStudentByEmail() {
  const { userId } = await auth();
  if (!userId) return null;

  const { clerkClient } = await import("@clerk/nextjs/server");
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const emails = user.emailAddresses.map((e) => e.emailAddress.toLowerCase());
  if (emails.length === 0) return null;

  const candidates = await db.query.students.findMany({
    where: sql`lower(${students.email}) in (${sql.join(
      emails.map((e) => sql`${e}`),
      sql`, `,
    )})`,
  });
  const match = candidates.find((r) => !(r.clerkUserId ?? "").startsWith("user_"));
  if (!match) return null;

  await db
    .update(students)
    .set({ clerkUserId: userId })
    .where(eq(students.id, match.id));
  const { logAudit } = await import("@/lib/audit");
  await logAudit(db, {
    actorClerkUserId: userId,
    action: "account.self_linked",
    targetType: "student",
    targetId: match.id,
    metadata: { matricNo: match.matricNo, verifiedBy: "email match (auto)" },
  });
  return { ...match, clerkUserId: userId };
}

/** Does the given staff member teach this course in this offering? */
export async function staffTeaches(
  staffId: string,
  courseId: string,
  session: string,
  semester: "first" | "second",
): Promise<boolean> {
  const row = await db.query.teachingAssignments.findFirst({
    where: and(
      eq(teachingAssignments.staffId, staffId),
      eq(teachingAssignments.courseId, courseId),
      eq(teachingAssignments.session, session),
      eq(teachingAssignments.semester, semester),
    ),
  });
  return !!row;
}

/** Course offerings (with course info) this staff member currently teaches. */
export async function listMyCourseOfferings(staffId: string) {
  return db
    .select({
      offeringId: teachingAssignments.id,
      courseId: courses.id,
      code: courses.code,
      title: courses.title,
      session: teachingAssignments.session,
      semester: teachingAssignments.semester,
    })
    .from(teachingAssignments)
    .innerJoin(courses, eq(courses.id, teachingAssignments.courseId))
    .where(eq(teachingAssignments.staffId, staffId))
    .orderBy(teachingAssignments.session, courses.code);
}

/** True when the current Clerk session has the coarse 'admin' role. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  return (await getRole()) === "admin";
}

export type StaffRow = NonNullable<Awaited<ReturnType<typeof currentStaff>>>;
export type StudentRow = NonNullable<Awaited<ReturnType<typeof currentStudent>>>;
