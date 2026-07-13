import "server-only";
import { isCurrentUserAdmin } from "@/lib/auth/context";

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

export async function requireAdmin(): Promise<void> {
  if (!(await isCurrentUserAdmin())) throw new ApiError(403, "Admin access required");
}

export function requireString(v: unknown, name: string): string {
  if (typeof v !== "string" || v.trim() === "") {
    throw new ApiError(400, `${name} is required`);
  }
  return v.trim();
}

export function parseSemester(v: unknown): "first" | "second" {
  if (v === "first" || v === "second") return v;
  throw new ApiError(400, "semester must be 'first' or 'second'");
}
