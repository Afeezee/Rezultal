import { db } from "@/db";
import { publishCourseResults } from "@/lib/results/publish";
import { staffTeaches } from "@/lib/auth/context";
import {
  ApiError,
  jsonError,
  parseSemester,
  requireStaff,
  requireString,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// POST /api/staff/courses/[courseId]/publish — publish validated scores and run
// the downstream GPA/aggregation/notification pipeline.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { courseId } = await params;
    const body = (await req.json()) as { session?: string; semester?: string };
    const session = requireString(body.session, "session");
    const semester = parseSemester(body.semester);

    if (!(await staffTeaches(staff.id, courseId, session, semester))) {
      throw new ApiError(403, "You are not assigned to teach this course offering");
    }

    const result = await publishCourseResults(db, { courseId, session, semester });
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
