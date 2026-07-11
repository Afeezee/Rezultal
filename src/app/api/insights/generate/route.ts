import { db } from "@/db";
import { generateInsight, type InsightScope } from "@/lib/llm/insights";
import { canViewScope } from "@/lib/llm/access";
import { ApiError, jsonError, parseSemester, requireString } from "@/lib/api/staff";

export const runtime = "nodejs";

const SCOPE_TYPES: InsightScope[] = ["student", "course", "class", "department", "faculty"];

function parseScope(v: unknown): InsightScope {
  if (typeof v === "string" && (SCOPE_TYPES as string[]).includes(v)) {
    return v as InsightScope;
  }
  throw new ApiError(400, "scopeType must be one of " + SCOPE_TYPES.join(", "));
}

// POST /api/insights/generate — explicit trigger to (re)generate a cached
// insight. NEVER called automatically from a page render; the dashboard shows
// a "Generate insight" action that calls this.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      scopeType?: string;
      scopeId?: string;
      session?: string;
      semester?: string;
    };
    const ref = {
      scopeType: parseScope(body.scopeType),
      scopeId: requireString(body.scopeId, "scopeId"),
      session: requireString(body.session, "session"),
      semester: parseSemester(body.semester),
    };

    if (!(await canViewScope(ref))) throw new ApiError(403, "Not permitted for this scope");

    const text = await generateInsight(db, ref);
    if (text === null) {
      return Response.json(
        { insight: null, message: "No data yet, or the LLM is not configured" },
        { status: 200 },
      );
    }
    return Response.json({ insight: text });
  } catch (e) {
    return jsonError(e);
  }
}
