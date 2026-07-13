import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { createIdentityUpload } from "@/lib/import/phase1";
import { adminCanAccessCollege } from "@/lib/auth/context";
import {
  ApiError,
  jsonError,
  parseSemester,
  requireAdmin,
  requireString,
} from "@/lib/api/admin";

export const runtime = "nodejs";

// POST /api/admin/import — parse a semester workbook (Phase 1, identity).
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { userId } = await auth();
    const form = await req.formData();

    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "file is required");
    const collegeId = requireString(form.get("collegeId"), "collegeId");
    const session = requireString(form.get("session"), "session");
    const semester = parseSemester(form.get("semester"));

    if (!(await adminCanAccessCollege(collegeId))) {
      throw new ApiError(403, "You are not scoped to this college");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let result;
    try {
      result = await createIdentityUpload(db, {
        collegeId,
        uploadedBy: userId!,
        session,
        semester,
        fileName: file.name,
        buffer,
      });
    } catch (e) {
      throw new ApiError(400, `Could not parse workbook: ${(e as Error).message}`);
    }

    return Response.json(result, { status: 201 });
  } catch (e) {
    return jsonError(e);
  }
}
