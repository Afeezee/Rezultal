import { db } from "@/db";
import { parseUpload } from "@/lib/ingest/parse";
import { createUpload } from "@/lib/ingest/service";
import { staffTeaches } from "@/lib/auth/context";
import {
  ApiError,
  jsonError,
  parseSemester,
  requireStaff,
  requireString,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// POST /api/staff/uploads — parse an uploaded spreadsheet (stage a).
export async function POST(req: Request) {
  try {
    const staff = await requireStaff();
    const form = await req.formData();

    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "file is required");
    const courseId = requireString(form.get("courseId"), "courseId");
    const session = requireString(form.get("session"), "session");
    const semester = parseSemester(form.get("semester"));

    if (!(await staffTeaches(staff.id, courseId, session, semester))) {
      throw new ApiError(403, "You are not assigned to teach this course offering");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let parsed;
    try {
      parsed = parseUpload(file.name, buffer);
    } catch (e) {
      throw new ApiError(400, `Could not parse file: ${(e as Error).message}`);
    }
    if (parsed.rowCount === 0) throw new ApiError(400, "No data rows found in file");

    const result = await createUpload(db, {
      lecturerId: staff.id,
      courseId,
      session,
      semester,
      fileName: file.name,
      parsed,
    });

    return Response.json(result, { status: 201 });
  } catch (e) {
    return jsonError(e);
  }
}
