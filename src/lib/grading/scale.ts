// Oduduwa University 5-point grading scale. This is the single source of truth
// for grade boundaries and grade points — change here, and GPA/CGPA follow.

export type Grade = "A" | "B" | "C" | "D" | "E" | "F";

export interface GradeBand {
  grade: Grade;
  /** Inclusive lower bound of total score (0–100). */
  min: number;
  /** Grade point on the 5.0 scale. */
  point: number;
}

// Ordered highest → lowest. Each band runs from `min` up to the next band's min.
export const GRADE_BANDS: readonly GradeBand[] = [
  { grade: "A", min: 70, point: 5 },
  { grade: "B", min: 60, point: 4 },
  { grade: "C", min: 50, point: 3 },
  { grade: "D", min: 45, point: 2 },
  { grade: "E", min: 40, point: 1 },
  { grade: "F", min: 0, point: 0 },
] as const;

/** Minimum total score to pass a course (grade E and above). */
export const PASS_MARK = 40;

/** Highest valid total score. */
export const MAX_SCORE = 100;

/** Map a total score (0–100) to its grade band. Throws if out of range. */
export function bandFromScore(totalScore: number): GradeBand {
  if (
    typeof totalScore !== "number" ||
    Number.isNaN(totalScore) ||
    totalScore < 0 ||
    totalScore > MAX_SCORE
  ) {
    throw new RangeError(
      `total score must be a number in [0, ${MAX_SCORE}], got ${totalScore}`,
    );
  }
  // Bands are ordered high→low; first whose min the score meets wins.
  for (const band of GRADE_BANDS) {
    if (totalScore >= band.min) return band;
  }
  // Unreachable: the last band has min 0.
  throw new Error("no grade band matched");
}

/** Letter grade for a total score. */
export function gradeFromScore(totalScore: number): Grade {
  return bandFromScore(totalScore).grade;
}

/** Grade point for a total score. */
export function pointFromScore(totalScore: number): number {
  return bandFromScore(totalScore).point;
}

/** Grade point for a letter grade. */
export function pointFromGrade(grade: Grade): number {
  const band = GRADE_BANDS.find((b) => b.grade === grade);
  if (!band) throw new RangeError(`unknown grade: ${grade}`);
  return band.point;
}

/** True when a total score is a pass (E or better). */
export function isPass(totalScore: number): boolean {
  return totalScore >= PASS_MARK;
}
