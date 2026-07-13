import { eq } from "drizzle-orm";
import { db } from "@/db";
import { departments } from "@/db/schema";
import { listAtRiskInDepartment } from "@/lib/at-risk/service";
import {
  adminCanAccessCollege,
  currentStaff,
  isCurrentUserAdmin,
} from "@/lib/auth/context";
import { ApiError, jsonError, parseSemester, requireString } from "@/lib/api/admin";

export const runtime = "nodejs";

// GET /api/admin/at-risk?departmentId=&session=&semester=
// Admin (college-scoped) or the department's HOD.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const departmentId = requireString(url.searchParams.get("departmentId"), "departmentId");
    const session = requireString(url.searchParams.get("session"), "session");
    const semester = parseSemester(url.searchParams.get("semester"));

    const dept = await db.query.departments.findFirst({ where: eq(departments.id, departmentId) });
    if (!dept) throw new ApiError(404, "Department not found");

    let allowed = false;
    if (await isCurrentUserAdmin()) {
      allowed = await adminCanAccessCollege(dept.collegeId);
    } else {
      const staff = await currentStaff();
      allowed = !!staff && staff.subrole === "hod" && staff.departmentId === departmentId;
    }
    if (!allowed) throw new ApiError(403, "Admin or department HOD access required");

    const flagged = await listAtRiskInDepartment(db, departmentId, session, semester);
    return Response.json({ flagged });
  } catch (e) {
    return jsonError(e);
  }
}
