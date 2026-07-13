import "server-only";
import { currentStaff, staffAssigned, type StaffRow } from "@/lib/auth/context";
import { ApiError } from "./admin";

export { ApiError, jsonError, requireString, parseSemester } from "./admin";

/** Resolve the current staff member or throw a 403. */
export async function requireStaff(): Promise<StaffRow> {
  const staff = await currentStaff();
  if (!staff) throw new ApiError(403, "Not a staff member");
  return staff;
}

/** Assert the current staff member is assigned to this course offering. */
export async function requireAssignment(
  staffId: string,
  courseId: string,
  session: string,
  semester: "first" | "second",
) {
  if (!(await staffAssigned(staffId, courseId, session, semester))) {
    throw new ApiError(403, "You are not assigned to this course offering");
  }
}
