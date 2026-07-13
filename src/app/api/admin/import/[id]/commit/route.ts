import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workbookUploads } from "@/db/schema";
import { commitIdentityUpload } from "@/lib/import/phase1";
import { adminCanAccessCollege } from "@/lib/auth/context";
import { ApiError, jsonError, requireAdmin } from "@/lib/api/admin";

export const runtime = "nodejs";

// POST /api/admin/import/[id]/commit — bulk create students/cohorts/enrolments.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await params;

    const upload = await db.query.workbookUploads.findFirst({
      where: eq(workbookUploads.id, id),
    });
    if (!upload) throw new ApiError(404, "Upload not found");
    if (!(await adminCanAccessCollege(upload.collegeId))) {
      throw new ApiError(403, "You are not scoped to this college");
    }

    const result = await commitIdentityUpload(db, id);
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
