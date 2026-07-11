/**
 * Pure row-to-student matching core. The DB layer supplies a lookup built from
 * `enrolments` for the course/session/semester; this logic classifies each row
 * and flags the conditions the review screen must surface.
 */

export type MatchStatus = "matched" | "ambiguous" | "unmatched";

/** Candidate enrolment for a matric number. */
export interface EnrolmentCandidate {
  studentId: string;
  enrolmentId: string;
  studentName?: string;
}

export interface RowToMatch {
  rowIndex: number;
  matricNo: string;
}

export interface RowMatchResult {
  rowIndex: number;
  matricNo: string;
  status: MatchStatus;
  studentId: string | null;
  enrolmentId: string | null;
  studentName: string | null;
  /** matric appears more than once in the uploaded file */
  duplicateInFile: boolean;
  /** this enrolment already has a score row (possible re-upload/correction) */
  alreadyHasScore: boolean;
}

/** Normalize a matric number for comparison (case/space-insensitive). */
export function normalizeMatric(m: string): string {
  return m.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Classify each row against the enrolment lookup.
 *
 * @param rows           rows to match (with their matric numbers)
 * @param lookup         normalized matric → candidate enrolments
 * @param scoredEnrolmentIds enrolment ids that already have a scores row
 */
export function matchRows(
  rows: RowToMatch[],
  lookup: Map<string, EnrolmentCandidate[]>,
  scoredEnrolmentIds: Set<string> = new Set(),
): RowMatchResult[] {
  // Count matric occurrences within the file for duplicate flagging.
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = normalizeMatric(r.matricNo);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return rows.map((r) => {
    const key = normalizeMatric(r.matricNo);
    const candidates = key ? (lookup.get(key) ?? []) : [];
    const duplicateInFile = key !== "" && (counts.get(key) ?? 0) > 1;

    let status: MatchStatus;
    let studentId: string | null = null;
    let enrolmentId: string | null = null;
    let studentName: string | null = null;

    if (candidates.length === 1) {
      status = "matched";
      studentId = candidates[0].studentId;
      enrolmentId = candidates[0].enrolmentId;
      studentName = candidates[0].studentName ?? null;
    } else if (candidates.length > 1) {
      status = "ambiguous";
    } else {
      status = "unmatched";
    }

    const alreadyHasScore =
      enrolmentId !== null && scoredEnrolmentIds.has(enrolmentId);

    return {
      rowIndex: r.rowIndex,
      matricNo: r.matricNo,
      status,
      studentId,
      enrolmentId,
      studentName,
      duplicateInFile,
      alreadyHasScore,
    };
  });
}
