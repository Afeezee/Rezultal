/**
 * Rule-based column mapping: match a spreadsheet's arbitrary headers to our
 * canonical fields. Runs FIRST; headers it can't confidently resolve are
 * returned in `unresolved` for the LLM fallback (Step 8) and/or lecturer
 * confirmation. Nothing here is ever auto-committed without confirmation.
 */

export type CanonicalField =
  | "matric_no"
  | "ca_score"
  | "exam_score"
  | "total_score";

export const CANONICAL_FIELDS: readonly CanonicalField[] = [
  "matric_no",
  "ca_score",
  "exam_score",
  "total_score",
];

// Known aliases per field (normalized: lowercased, non-alphanumerics removed).
const ALIASES: Record<CanonicalField, string[]> = {
  matric_no: [
    "matricno", "matric", "matricnumber", "matno", "matricno",
    "regno", "regnumber", "registrationnumber", "registration", "regnum",
    "studentid", "studentno", "studentnumber", "matriculation",
    "matriculationnumber", "matricnumber",
  ],
  ca_score: [
    "ca", "cascore", "continuousassessment", "camark", "camarks",
    "test", "testscore", "coursework", "classwork", "ca30", "ca40",
  ],
  exam_score: [
    "exam", "examscore", "examination", "examinationscore", "finalexam",
    "exammark", "exammarks", "theory", "exam60", "exam70",
  ],
  total_score: [
    "total", "totalscore", "aggregate", "aggregatescore", "grandtotal",
    "overall", "overallscore", "finaltotal", "totalmark", "totalmarks",
  ],
};

const CONFIDENT = 0.7; // at/above → resolved; below → needs confirmation

export interface FieldMatch {
  field: CanonicalField;
  header: string | null;
  confidence: number; // 0..1
}

export interface HeaderMappingResult {
  /** canonical field → chosen source header (or null). */
  mapping: Record<CanonicalField, string | null>;
  details: FieldMatch[];
  /** fields whose match is missing or below the confidence threshold. */
  unresolved: CanonicalField[];
}

export function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

/** Similarity of a header to a single alias, 0..1. */
function aliasScore(headerNorm: string, alias: string): number {
  if (headerNorm === alias) return 1;
  // Very short aliases (e.g. "ca") only match exactly, to avoid false hits.
  if (alias.length <= 2) return 0;
  if (headerNorm.includes(alias) || alias.includes(headerNorm)) return 0.85;
  const dist = levenshtein(headerNorm, alias);
  const ratio = 1 - dist / Math.max(headerNorm.length, alias.length);
  return ratio >= 0.8 ? ratio * 0.8 : 0;
}

/** Best alias score of a header for a field. */
function fieldScore(headerNorm: string, field: CanonicalField): number {
  let best = 0;
  for (const alias of ALIASES[field]) {
    const s = aliasScore(headerNorm, alias);
    if (s > best) best = s;
  }
  return best;
}

/**
 * Greedily assign headers to fields by descending score, so each header maps to
 * at most one field and vice-versa.
 */
export function matchHeaders(headers: string[]): HeaderMappingResult {
  const norm = headers.map(normalizeHeader);

  // Score every (field, header) pair.
  const pairs: { field: CanonicalField; headerIdx: number; score: number }[] =
    [];
  for (const field of CANONICAL_FIELDS) {
    norm.forEach((hn, idx) => {
      const score = fieldScore(hn, field);
      if (score > 0) pairs.push({ field, headerIdx: idx, score });
    });
  }
  pairs.sort((a, b) => b.score - a.score);

  const assignedField = new Map<CanonicalField, { header: string; score: number }>();
  const usedHeader = new Set<number>();
  for (const p of pairs) {
    if (assignedField.has(p.field) || usedHeader.has(p.headerIdx)) continue;
    assignedField.set(p.field, { header: headers[p.headerIdx], score: p.score });
    usedHeader.add(p.headerIdx);
  }

  const details: FieldMatch[] = CANONICAL_FIELDS.map((field) => {
    const a = assignedField.get(field);
    return { field, header: a?.header ?? null, confidence: a?.score ?? 0 };
  });

  const mapping = Object.fromEntries(
    details.map((d) => [d.field, d.confidence >= CONFIDENT ? d.header : null]),
  ) as Record<CanonicalField, string | null>;

  const unresolved = details
    .filter((d) => d.confidence < CONFIDENT)
    .map((d) => d.field);

  return { mapping, details, unresolved };
}

export { CONFIDENT as CONFIDENCE_THRESHOLD };
