import "server-only";
import { currentStudent, type StudentRow } from "@/lib/auth/context";
import { ApiError } from "./staff";

export { ApiError, jsonError } from "./staff";

/** Resolve the current student or throw a 403. */
export async function requireStudent(): Promise<StudentRow> {
  const student = await currentStudent();
  if (!student) throw new ApiError(403, "Not a student");
  return student;
}
