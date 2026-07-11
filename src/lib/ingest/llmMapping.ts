import "server-only";
import { groqChat, isGroqConfigured } from "@/lib/llm/groq";
import { CANONICAL_FIELDS, type CanonicalField } from "./headerMatch";

/**
 * LLM fallback for column mapping (spec stage 2b). Used ONLY for fields the
 * rule-based matcher couldn't resolve. Returns proposed header names, validated
 * to be actual headers from the file. The result is a SUGGESTION — it is still
 * shown to the lecturer for confirmation and never auto-committed.
 */
export async function llmSuggestMapping(
  headers: string[],
  sampleRows: Record<string, string>[],
  unresolved: CanonicalField[],
): Promise<Partial<Record<CanonicalField, string | null>>> {
  if (!isGroqConfigured() || unresolved.length === 0) return {};

  const sample = sampleRows.slice(0, 3);
  const text = await groqChat(
    [
      {
        role: "system",
        content:
          "You map spreadsheet column headers to canonical student-result fields. " +
          "Respond with ONLY a JSON object, no prose, no code fences. Keys are the " +
          "canonical fields; each value is the EXACT header string from the file that " +
          "best matches, or null if none fits. Canonical fields: matric_no (student " +
          "identifier), ca_score (continuous assessment), exam_score, total_score.",
      },
      {
        role: "user",
        content: `Headers: ${JSON.stringify(headers)}
Sample rows: ${JSON.stringify(sample)}
Only propose these unresolved fields: ${JSON.stringify(unresolved)}`,
      },
    ],
    { temperature: 0, maxTokens: 200 },
  );

  const parsed = safeParseJson(text);
  if (!parsed) return {};

  const headerSet = new Set(headers);
  const out: Partial<Record<CanonicalField, string | null>> = {};
  for (const field of unresolved) {
    const val = parsed[field];
    if (typeof val === "string" && headerSet.has(val)) {
      out[field] = val;
    } else {
      out[field] = null;
    }
  }
  // Guard against fields the model wasn't asked about.
  for (const key of Object.keys(out) as CanonicalField[]) {
    if (!CANONICAL_FIELDS.includes(key)) delete out[key];
  }
  return out;
}

function safeParseJson(text: string): Record<string, unknown> | null {
  // Strip accidental code fences.
  const cleaned = text
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    const obj = JSON.parse(cleaned);
    return obj && typeof obj === "object" ? (obj as Record<string, unknown>) : null;
  } catch {
    // Try to find the first {...} block.
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}
