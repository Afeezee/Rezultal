import { pointFromScore, type Grade, pointFromGrade } from "./scale";

/** A course result as it enters a GPA computation. */
export interface GradedCourse {
  creditUnits: number;
  gradePoint: number;
}

/** Round to 2 decimal places, half-up, avoiding binary-float drift. */
export function round2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

function assertValidCourse(c: GradedCourse): void {
  if (!Number.isInteger(c.creditUnits) || c.creditUnits <= 0) {
    throw new RangeError(
      `creditUnits must be a positive integer, got ${c.creditUnits}`,
    );
  }
  if (c.gradePoint < 0 || c.gradePoint > 5) {
    throw new RangeError(`gradePoint must be in [0, 5], got ${c.gradePoint}`);
  }
}

/** Quality points for a course = credit units × grade point. */
export function qualityPoints(c: GradedCourse): number {
  assertValidCourse(c);
  return c.creditUnits * c.gradePoint;
}

/**
 * GPA = Σ(credit units × grade point) / Σ(credit units), rounded to 2 dp.
 * Used for both the per-semester GPA and — when passed every course taken so
 * far — the cumulative CGPA. Returns 0 when there are no credit units.
 */
export function computeGpa(courses: readonly GradedCourse[]): number {
  let totalCredits = 0;
  let totalQuality = 0;
  for (const c of courses) {
    totalCredits += c.creditUnits;
    totalQuality += qualityPoints(c);
  }
  if (totalCredits === 0) return 0;
  return round2(totalQuality / totalCredits);
}

/** CGPA over every course taken to date — same weighted formula as GPA. */
export function computeCgpa(allCourses: readonly GradedCourse[]): number {
  return computeGpa(allCourses);
}

/** Convert a raw total score + credit units into a GradedCourse. */
export function gradedFromScore(
  creditUnits: number,
  totalScore: number,
): GradedCourse {
  return { creditUnits, gradePoint: pointFromScore(totalScore) };
}

/** Convert a letter grade + credit units into a GradedCourse. */
export function gradedFromGrade(
  creditUnits: number,
  grade: Grade,
): GradedCourse {
  return { creditUnits, gradePoint: pointFromGrade(grade) };
}
