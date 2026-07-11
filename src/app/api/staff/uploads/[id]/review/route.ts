import { db } from "@/db";
import { reviewUpload } from "@/lib/ingest/service";
import { jsonError, requireOwnedUpload, requireStaff } from "@/lib/api/staff";

export const runtime = "nodejs";

// GET /api/staff/uploads/[id]/review — validated + matched preview (stage c/d).
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const staff = await requireStaff();
    const { id } = await params;
    await requireOwnedUpload(id, staff.id);
    const review = await reviewUpload(db, id);
    return Response.json(review);
  } catch (e) {
    return jsonError(e);
  }
}
