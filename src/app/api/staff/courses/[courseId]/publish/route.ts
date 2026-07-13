import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { publishCourseResults } from "@/lib/results/publish";
import {
  jsonError,
  parseSemester,
  requireAssignment,
  requireStaff,
  requireString,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// POST /api/staff/courses/[courseId]/publish
export async function POST(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { userId } = await auth();
    const { courseId } = await params;
    const body = (await req.json()) as { session?: string; semester?: string };
    const session = requireString(body.session, "session");
    const semester = parseSemester(body.semester);
    await requireAssignment(staff.id, courseId, session, semester);

    const result = await publishCourseResults(db, {
      courseId,
      session,
      semester,
      actorClerkUserId: userId!,
    });
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
