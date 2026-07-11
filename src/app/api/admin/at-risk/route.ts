import { db } from "@/db";
import { listAtRiskInDepartment } from "@/lib/at-risk/service";
import { currentStaff, isCurrentUserAdmin } from "@/lib/auth/context";
import { ApiError, jsonError, parseSemester, requireString } from "@/lib/api/staff";

export const runtime = "nodejs";

// GET /api/admin/at-risk?departmentId=&session=&semester= — admin, or the HOD
// of that department.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const departmentId = requireString(url.searchParams.get("departmentId"), "departmentId");
    const session = requireString(url.searchParams.get("session"), "session");
    const semester = parseSemester(url.searchParams.get("semester"));

    const isAdmin = await isCurrentUserAdmin();
    if (!isAdmin) {
      const staff = await currentStaff();
      if (!staff || staff.role !== "hod" || staff.departmentId !== departmentId) {
        throw new ApiError(403, "Admin or department HOD access required");
      }
    }

    const flagged = await listAtRiskInDepartment(db, departmentId, session, semester);
    return Response.json({ flagged });
  } catch (e) {
    return jsonError(e);
  }
}
