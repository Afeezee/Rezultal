import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workbookUploads } from "@/db/schema";
import { flaggedRows } from "@/lib/import/phase1";
import { adminCanAccessCollege } from "@/lib/auth/context";
import { ApiError, jsonError, requireAdmin } from "@/lib/api/admin";

export const runtime = "nodejs";

// GET /api/admin/import/[id]/flagged — rows needing human attention.
export async function GET(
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
    const rows = await flaggedRows(db, id);
    return Response.json({
      rows: rows.map((r) => ({
        sheetName: r.sheetName,
        rowIndex: r.rowIndex,
        raw: r.rawData,
        issues: r.issues,
        suggestedCorrection: r.suggestedCorrection,
      })),
    });
  } catch (e) {
    return jsonError(e);
  }
}
