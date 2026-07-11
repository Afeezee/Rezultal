import { jsonError, requireStaff } from "@/lib/api/staff";
import { listMyCourseOfferings } from "@/lib/auth/context";

export const runtime = "nodejs";

// GET /api/staff/courses — this lecturer's course offerings.
export async function GET() {
  try {
    const staff = await requireStaff();
    const offerings = await listMyCourseOfferings(staff.id);
    return Response.json({ offerings });
  } catch (e) {
    return jsonError(e);
  }
}
