/**
 * Lightweight, deterministic at-risk flagging. Explainable rules only — no
 * trained model. Every flag comes with human-readable reasons.
 */

export interface CgpaPoint {
  session: string;
  semester: "first" | "second";
  cgpa: number;
}

export interface AtRiskInput {
  /** CGPA history in chronological order (oldest → newest). */
  cgpaHistory: readonly CgpaPoint[];
  /** Count of this semester's courses scored below the pass mark. */
  coursesBelowPass: number;
}

export interface AtRiskAssessment {
  atRisk: boolean;
  reasons: string[];
}

/** A semester-over-semester CGPA fall larger than this flags the student. */
export const CGPA_DROP_THRESHOLD = 0.5;
/** This many failed courses in a semester flags the student. */
export const MIN_FAILS_TO_FLAG = 2;
/** A CGPA at/below this is flagged regardless of trend. */
export const LOW_CGPA_THRESHOLD = 1.5;

export function assessAtRisk(input: AtRiskInput): AtRiskAssessment {
  const reasons: string[] = [];
  const history = input.cgpaHistory;

  if (history.length >= 2) {
    const prev = history[history.length - 2];
    const curr = history[history.length - 1];
    const drop = prev.cgpa - curr.cgpa;
    if (drop > CGPA_DROP_THRESHOLD) {
      reasons.push(
        `CGPA dropped ${drop.toFixed(2)} (${prev.cgpa.toFixed(2)} → ${curr.cgpa.toFixed(
          2,
        )}) since last semester`,
      );
    }
  }

  const latest = history[history.length - 1];
  if (latest && latest.cgpa <= LOW_CGPA_THRESHOLD) {
    reasons.push(`CGPA is ${latest.cgpa.toFixed(2)} (at/below ${LOW_CGPA_THRESHOLD})`);
  }

  if (input.coursesBelowPass >= MIN_FAILS_TO_FLAG) {
    reasons.push(`${input.coursesBelowPass} courses below the pass mark this semester`);
  }

  return { atRisk: reasons.length > 0, reasons };
}
