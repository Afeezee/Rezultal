import { db } from "@/db";
import { commitUpload } from "@/lib/ingest/service";
import { jsonError, requireOwnedUpload, requireStaff } from "@/lib/api/staff";

export const runtime = "nodejs";

// POST /api/staff/uploads/[id]/commit — write validated rows to scores (stage e).
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const staff = await requireStaff();
    const { id } = await params;
    await requireOwnedUpload(id, staff.id);
    const result = await commitUpload(db, id, staff.id);
    return Response.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
