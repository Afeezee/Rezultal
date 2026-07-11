import { GRADE_BANDS, PASS_MARK, round2, type Grade } from "@/lib/grading";

/** One score's worth of data feeding an aggregate. */
export interface ScoreDatum {
  totalScore: number;
  grade: Grade;
}

export interface AggregateStats {
  count: number;
  meanScore: number | null;
  /** percentage (0–100) of scores at or above the pass mark */
  passRate: number | null;
  gradeDistribution: Record<Grade, number>;
}

function emptyDistribution(): Record<Grade, number> {
  const d = {} as Record<Grade, number>;
  for (const b of GRADE_BANDS) d[b.grade] = 0;
  return d;
}

/**
 * Pure aggregation over a set of scores. The LLM never sees this raw list —
 * only the summary this produces. Empty input yields nulls (not zeros) for the
 * numeric measures, so "no data" is distinguishable from "everyone scored 0".
 */
export function computeAggregate(data: readonly ScoreDatum[]): AggregateStats {
  const gradeDistribution = emptyDistribution();
  if (data.length === 0) {
    return { count: 0, meanScore: null, passRate: null, gradeDistribution };
  }

  let sum = 0;
  let passes = 0;
  for (const d of data) {
    sum += d.totalScore;
    if (d.totalScore >= PASS_MARK) passes++;
    gradeDistribution[d.grade] = (gradeDistribution[d.grade] ?? 0) + 1;
  }

  return {
    count: data.length,
    meanScore: round2(sum / data.length),
    passRate: round2((passes / data.length) * 100),
    gradeDistribution,
  };
}

/** Signed delta between a current and previous aggregate mean, or null. */
export function meanDelta(
  current: number | null,
  previous: number | null,
): number | null {
  if (current === null || previous === null) return null;
  return round2(current - previous);
}
