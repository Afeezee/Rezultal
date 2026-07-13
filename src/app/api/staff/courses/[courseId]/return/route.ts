import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { reviewScoreReturn, commitScoreReturn } from "@/lib/import/phase2";
import {
  ApiError,
  jsonError,
  parseSemester,
  requireAssignment,
  requireStaff,
  requireString,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// POST /api/staff/courses/[courseId]/return — parse+review a filled sheet.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { userId } = await auth();
    const { courseId } = await params;
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "file is required");
    const session = requireString(form.get("session"), "session");
    const semester = parseSemester(form.get("semester"));

    await requireAssignment(staff.id, courseId, session, semester);

    const buffer = Buffer.from(await file.arrayBuffer());
    let preview;
    try {
      preview = await reviewScoreReturn(
        db,
        { courseId, session, semester, staffId: staff.id, clerkUserId: userId! },
        { name: file.name, buffer },
      );
    } catch (e) {
      throw new ApiError(400, `Could not parse sheet: ${(e as Error).message}`);
    }
    return Response.json(preview, { status: 201 });
  } catch (e) {
    return jsonError(e);
  }
}

// PATCH /api/staff/courses/[courseId]/return — commit a reviewed upload.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  try {
    const staff = await requireStaff();
    const { userId } = await auth();
    const { courseId } = await params;
    const body = (await req.json()) as { uploadId?: string; session?: string; semester?: string };
    const uploadId = requireString(body.uploadId, "uploadId");
    const session = requireString(body.session, "session");
    const semester = parseSemester(body.semester);

    await requireAssignment(staff.id, courseId, session, semester);

    const result = await commitScoreReturn(
      db,
      { courseId, session, semester, staffId: staff.id, clerkUserId: userId! },
      uploadId,
    );
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
