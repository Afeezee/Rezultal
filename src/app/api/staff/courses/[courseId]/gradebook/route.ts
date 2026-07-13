import { db } from "@/db";
import { getGradebook, saveGradebook } from "@/lib/import/gradebook";
import {
  ApiError,
  jsonError,
  parseSemester,
  requireAssignment,
  requireStaff,
  requireString,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// GET /api/staff/courses/[courseId]/gradebook?session=&semester=
export async function GET(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { courseId } = await params;
    const url = new URL(req.url);
    const session = requireString(url.searchParams.get("session"), "session");
    const semester = parseSemester(url.searchParams.get("semester"));
    await requireAssignment(staff.id, courseId, session, semester);
    const rows = await getGradebook(db, { courseId, session, semester });
    return Response.json({ rows });
  } catch (e) {
    return jsonError(e);
  }
}

// PATCH /api/staff/courses/[courseId]/gradebook — save manual scores.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { courseId } = await params;
    const body = (await req.json()) as {
      session?: string;
      semester?: string;
      rows?: { enrolmentId: string; att: number | null; ca: number | null; exam: number | null }[];
    };
    const session = requireString(body.session, "session");
    const semester = parseSemester(body.semester);
    await requireAssignment(staff.id, courseId, session, semester);
    if (!Array.isArray(body.rows)) throw new ApiError(400, "rows array is required");
    const result = await saveGradebook(db, staff.id, body.rows);
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
