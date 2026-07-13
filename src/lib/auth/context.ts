import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import {
  collegeOfficers,
  courseAssignments,
  courses,
  staff,
  students,
} from "@/db/schema";
import { getRole } from "@/lib/roles";

/**
 * Server-side authorization context.
 *
 * Until every route is migrated to the RLS-scoped client, per-user reads go
 * through the OWNER client and access is enforced IN CODE here (mirroring the
 * RLS policies, which are already applied + tested). The policies are the
 * eventual authoritative backstop.
 */

export async function currentStaff() {
  const { userId } = await auth();
  if (!userId) return null;
  return (
    (await db.query.staff.findFirst({ where: eq(staff.clerkUserId, userId) })) ??
    null
  );
}

export async function currentStudent() {
  const { userId } = await auth();
  if (!userId) return null;
  return (
    (await db.query.students.findFirst({
      where: eq(students.clerkUserId, userId),
    })) ?? null
  );
}

export async function isCurrentUserAdmin(): Promise<boolean> {
  return (await getRole()) === "admin";
}

/**
 * Zero-friction linking: if a pre-imported student record carries an email
 * matching the signed-in account, link it automatically. Since Phase 1 import
 * loads every student with their email, this makes auto-link the DEFAULT path
 * — claim-and-approve is only a fallback. Never overwrites a record already
 * linked to a real Clerk account.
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
    where: sql`lower(${students.email}) in (${sql.join(emails.map((e) => sql`${e}`), sql`, `)})`,
  });
  const match = candidates.find((r) => !(r.clerkUserId ?? "").startsWith("user_"));
  if (!match) return null;

  await db.update(students).set({ clerkUserId: userId }).where(eq(students.id, match.id));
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

/**
 * The college an admin is scoped to as a college officer, or null. Null means
 * super-admin (unrestricted). Non-admins also get null — callers gate on
 * isCurrentUserAdmin first.
 */
export async function currentOfficerCollege(): Promise<string | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const row = await db.query.collegeOfficers.findFirst({
    where: eq(collegeOfficers.clerkUserId, userId),
  });
  return row?.collegeId ?? null;
}

/** True when the current admin may act on the given college. */
export async function adminCanAccessCollege(collegeId: string): Promise<boolean> {
  if (!(await isCurrentUserAdmin())) return false;
  const officer = await currentOfficerCollege();
  return officer === null || officer === collegeId;
}

/** Is the given staff member assigned to teach this course offering? */
export async function staffAssigned(
  staffId: string,
  courseId: string,
  session: string,
  semester: "first" | "second",
): Promise<boolean> {
  const row = await db.query.courseAssignments.findFirst({
    where: and(
      eq(courseAssignments.staffId, staffId),
      eq(courseAssignments.courseId, courseId),
      eq(courseAssignments.session, session),
      eq(courseAssignments.semester, semester),
    ),
  });
  return !!row;
}

/** Course offerings (with course + department) the staff member is assigned to. */
export async function listMyAssignments(staffId: string) {
  return db
    .select({
      assignmentId: courseAssignments.id,
      courseId: courses.id,
      code: courses.code,
      title: courses.title,
      creditUnits: courses.creditUnits,
      level: courses.level,
      departmentId: courses.departmentId,
      session: courseAssignments.session,
      semester: courseAssignments.semester,
    })
    .from(courseAssignments)
    .innerJoin(courses, eq(courses.id, courseAssignments.courseId))
    .where(eq(courseAssignments.staffId, staffId))
    .orderBy(courseAssignments.session, courses.code);
}

export type StaffRow = NonNullable<Awaited<ReturnType<typeof currentStaff>>>;
export type StudentRow = NonNullable<Awaited<ReturnType<typeof currentStudent>>>;
