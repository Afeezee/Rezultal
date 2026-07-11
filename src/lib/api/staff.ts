import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { scoreUploads } from "@/db/schema";
import { currentStaff, type StaffRow } from "@/lib/auth/context";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function jsonError(e: unknown) {
  if (e instanceof ApiError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error("API error:", e);
  return Response.json({ error: "Internal error" }, { status: 500 });
}

/** Resolve the current staff member or throw a 401/403. */
export async function requireStaff(): Promise<StaffRow> {
  const staff = await currentStaff();
  if (!staff) throw new ApiError(403, "Not a staff member");
  return staff;
}

export function parseSemester(v: unknown): "first" | "second" {
  if (v === "first" || v === "second") return v;
  throw new ApiError(400, "semester must be 'first' or 'second'");
}

export function requireString(v: unknown, name: string): string {
  if (typeof v !== "string" || v.trim() === "") {
    throw new ApiError(400, `${name} is required`);
  }
  return v.trim();
}

/** Load an upload and assert the current staff owns it. */
export async function requireOwnedUpload(uploadId: string, staffId: string) {
  const upload = await db.query.scoreUploads.findFirst({
    where: eq(scoreUploads.id, uploadId),
  });
  if (!upload) throw new ApiError(404, "Upload not found");
  if (upload.lecturerId !== staffId) {
    throw new ApiError(403, "You do not own this upload");
  }
  return upload;
}
