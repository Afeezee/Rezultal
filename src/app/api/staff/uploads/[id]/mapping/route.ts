import { db } from "@/db";
import { saveMapping, type FieldMapping } from "@/lib/ingest/service";
import { CANONICAL_FIELDS } from "@/lib/ingest/headerMatch";
import { llmSuggestMapping } from "@/lib/ingest/llmMapping";
import {
  ApiError,
  jsonError,
  requireOwnedUpload,
  requireStaff,
} from "@/lib/api/staff";

export const runtime = "nodejs";

// PATCH /api/staff/uploads/[id]/mapping — save the confirmed column mapping.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const staff = await requireStaff();
    const { id } = await params;
    await requireOwnedUpload(id, staff.id);

    const body = (await req.json()) as { mapping?: Record<string, unknown> };
    if (!body.mapping || typeof body.mapping !== "object") {
      throw new ApiError(400, "mapping object is required");
    }

    const mapping = {} as FieldMapping;
    for (const field of CANONICAL_FIELDS) {
      const v = body.mapping[field];
      mapping[field] = typeof v === "string" && v !== "" ? v : null;
    }

    await saveMapping(db, id, mapping);
    return Response.json({ ok: true, mapping });
  } catch (e) {
    return jsonError(e);
  }
}

// POST /api/staff/uploads/[id]/mapping — LLM suggestion for unresolved fields.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const staff = await requireStaff();
    const { id } = await params;
    const upload = await requireOwnedUpload(id, staff.id);

    const body = (await req.json()) as {
      unresolved?: string[];
      sampleRows?: Record<string, string>[];
    };
    const unresolved = (body.unresolved ?? []).filter((f) =>
      CANONICAL_FIELDS.includes(f as (typeof CANONICAL_FIELDS)[number]),
    ) as (typeof CANONICAL_FIELDS)[number][];

    const suggestion = await llmSuggestMapping(
      (upload.originalHeaders as string[]) ?? [],
      body.sampleRows ?? [],
      unresolved,
    );
    return Response.json({ suggestion });
  } catch (e) {
    return jsonError(e);
  }
}
