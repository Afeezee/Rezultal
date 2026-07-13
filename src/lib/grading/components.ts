import { gradeFromScore, type Grade } from "./scale";

/**
 * Score components, confirmed with the exams office:
 *   ATT (attendance) max 10 + CA max 20 + EXAM max 70 = total out of 100.
 *
 * TOTAL and GRADE are ALWAYS computed here — never read from a spreadsheet.
 * The sheet's own hand-typed TOTAL/GRADE are only ever displayed next to
 * these computed values as a mismatch warning on review screens.
 */
export const ATT_MAX = 10;
export const CA_MAX = 20;
export const EXAM_MAX = 70;

export interface ScoreComponents {
  att: number;
  ca: number;
  exam: number;
}

function assertComponent(label: string, value: number, max: number): void {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new RangeError(`${label} must be a number, got ${value}`);
  }
  if (value < 0 || value > max) {
    throw new RangeError(`${label} must be in [0, ${max}], got ${value}`);
  }
}

/** Total from components, validating each range. */
export function totalFromComponents(c: ScoreComponents): number {
  assertComponent("ATT", c.att, ATT_MAX);
  assertComponent("CA", c.ca, CA_MAX);
  assertComponent("EXAM", c.exam, EXAM_MAX);
  return c.att + c.ca + c.exam;
}

/** Compute the authoritative { total, grade } for a set of components. */
export function computeScore(c: ScoreComponents): { total: number; grade: Grade } {
  const total = totalFromComponents(c);
  return { total, grade: gradeFromScore(total) };
}
