import { db } from "@/db";
import { generateInsight, type InsightScope } from "@/lib/llm/insights";
import { canViewScope } from "@/lib/llm/access";
import { ApiError, jsonError, parseSemester, requireString } from "@/lib/api/admin";

export const runtime = "nodejs";

const SCOPES: InsightScope[] = ["student", "course", "cohort", "department", "college", "university"];
function parseScope(v: unknown): InsightScope {
  if (typeof v === "string" && (SCOPES as string[]).includes(v)) return v as InsightScope;
  throw new ApiError(400, "scopeType must be one of " + SCOPES.join(", "));
}

// POST /api/insights/generate — explicit (re)generation. Never on page render.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const ref = {
      scopeType: parseScope(body.scopeType),
      scopeId: requireString(body.scopeId, "scopeId"),
      session: requireString(body.session, "session"),
      semester: parseSemester(body.semester),
    };
    if (!(await canViewScope(ref))) throw new ApiError(403, "Not permitted for this scope");
    const text = await generateInsight(db, ref);
    if (text === null) {
      return Response.json({ insight: null, message: "No data yet, or the LLM is not configured" });
    }
    return Response.json({ insight: text });
  } catch (e) {
    return jsonError(e);
  }
}
