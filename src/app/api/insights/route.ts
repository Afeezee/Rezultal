import { db } from "@/db";
import { getCachedInsight, type InsightScope } from "@/lib/llm/insights";
import { canViewScope } from "@/lib/llm/access";
import { ApiError, jsonError, parseSemester, requireString } from "@/lib/api/staff";

export const runtime = "nodejs";

const SCOPE_TYPES: InsightScope[] = ["student", "course", "class", "department", "faculty"];

function parseScope(v: string | null): InsightScope {
  if (v && (SCOPE_TYPES as string[]).includes(v)) return v as InsightScope;
  throw new ApiError(400, "scopeType must be one of " + SCOPE_TYPES.join(", "));
}

// GET /api/insights?scopeType=&scopeId=&session=&semester= — cached insight
// only. Never triggers generation (safe to call from a page render).
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ref = {
      scopeType: parseScope(url.searchParams.get("scopeType")),
      scopeId: requireString(url.searchParams.get("scopeId"), "scopeId"),
      session: requireString(url.searchParams.get("session"), "session"),
      semester: parseSemester(url.searchParams.get("semester")),
    };

    if (!(await canViewScope(ref))) throw new ApiError(403, "Not permitted for this scope");

    const insight = await getCachedInsight(db, ref);
    return Response.json({ insight: insight ?? null });
  } catch (e) {
    return jsonError(e);
  }
}
