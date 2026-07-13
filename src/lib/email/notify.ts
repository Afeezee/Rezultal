import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { notificationsLog, students } from "@/db/schema";
import { isEmailConfigured, sendEmail } from "./postmark";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

/** Best-effort lookup of a student's primary email from Clerk. */
async function studentEmail(clerkUserId: string): Promise<string | null> {
  try {
    // Dynamic import so Clerk isn't loaded at module eval (keeps the pipeline
    // services usable outside a Next runtime, e.g. in scripts/tests).
    const { clerkClient } = await import("@clerk/nextjs/server");
    const client = await clerkClient();
    const user = await client.users.getUser(clerkUserId);
    return user.primaryEmailAddress?.emailAddress ?? null;
  } catch {
    return null;
  }
}

function semesterLabel(s: string): string {
  return s === "first" ? "First" : "Second";
}

/**
 * Notify a student (and guardian, if on file) that results are released. Always
 * writes a notifications_log row for every attempt — sent or failed.
 */
export async function notifyResultRelease(
  db: Db,
  args: { studentId: string; session: string; semester: "first" | "second" },
): Promise<boolean> {
  const student = await db.query.students.findFirst({
    where: eq(students.id, args.studentId),
  });
  if (!student) return false;

  const link = `${APP_URL}/student`;
  const subject = `Your ${args.session} ${semesterLabel(args.semester)} Semester results are available`;
  const textBody = `Hello,\n\nYour results for the ${args.session} ${semesterLabel(
    args.semester,
  )} semester have been released. View them here: ${link}\n\n— Oduduwa University (Rezultal)`;
  const htmlBody = `<p>Hello,</p><p>Your results for the <strong>${args.session} ${semesterLabel(
    args.semester,
  )} semester</strong> have been released.</p><p><a href="${link}">View your results</a></p><p>— Oduduwa University (Rezultal)</p>`;

  // Unlinked (pre-loaded) records have no Clerk account yet; identify them in
  // the log by their student row id instead.
  const recipientId = student.clerkUserId ?? `student:${student.id}`;

  const recipients: string[] = [];
  const clerkEmail = student.clerkUserId ? await studentEmail(student.clerkUserId) : null;
  if (clerkEmail) recipients.push(clerkEmail);
  else if (student.email) recipients.push(student.email);
  if (student.guardianEmail) recipients.push(student.guardianEmail);

  if (recipients.length === 0 || !isEmailConfigured()) {
    await db.insert(notificationsLog).values({
      recipientId,
      type: "result_release",
      channel: "email",
      status: isEmailConfigured() ? "failed" : "queued",
    });
    return false;
  }

  let anySent = false;
  for (const to of recipients) {
    const outcome = await sendEmail({ to, subject, htmlBody, textBody });
    await db.insert(notificationsLog).values({
      recipientId,
      type: "result_release",
      channel: "email",
      status: outcome.ok ? "sent" : "failed",
    });
    if (outcome.ok) anySent = true;
  }
  return anySent;
}
