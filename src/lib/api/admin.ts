import "server-only";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { ApiError } from "./staff";

export { ApiError, jsonError, requireString, parseSemester } from "./staff";

/** Assert the current user is an institution admin, or throw a 403. */
export async function requireAdmin(): Promise<void> {
  if (!(await isCurrentUserAdmin())) {
    throw new ApiError(403, "Admin access required");
  }
}
