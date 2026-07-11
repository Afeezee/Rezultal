import { gradeFromScore, MAX_SCORE, type Grade } from "@/lib/grading";
import type { CanonicalField } from "./headerMatch";

/** Values pulled out of a raw row via the confirmed column mapping. */
export interface ExtractedRow {
  matricNo: string;
  caRaw: string;
  examRaw: string;
  totalRaw: string;
}

export interface ValidatedRow {
  matricNo: string;
  caScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  grade: Grade | null;
  errors: string[];
}

/** Pull the mapped columns out of a raw row keyed by original headers. */
export function extractRow(
  raw: Record<string, string>,
  mapping: Record<CanonicalField, string | null>,
): ExtractedRow {
  const get = (f: CanonicalField) => {
    const h = mapping[f];
    return h ? (raw[h] ?? "").trim() : "";
  };
  return {
    matricNo: get("matric_no"),
    caRaw: get("ca_score"),
    examRaw: get("exam_score"),
    totalRaw: get("total_score"),
  };
}

/** Parse a score cell: "" → null; non-numeric → NaN (caller flags it). */
function parseScore(s: string): number | null {
  if (s === "") return null;
  const n = Number(s);
  return Number.isNaN(n) ? NaN : n;
}

function checkRange(
  label: string,
  value: number | null,
  errors: string[],
): number | null {
  if (value === null) return null;
  if (Number.isNaN(value)) {
    errors.push(`${label} is not a number`);
    return null;
  }
  if (value < 0) errors.push(`${label} is negative (${value})`);
  if (value > MAX_SCORE) errors.push(`${label} exceeds ${MAX_SCORE} (${value})`);
  return value;
}

/**
 * Validate one extracted row. Resolves the total (from the file, or CA+exam),
 * derives the grade, and collects every problem in `errors`. A row with a
 * non-empty `errors` array must not be committed.
 */
export function validateRow(row: ExtractedRow): ValidatedRow {
  const errors: string[] = [];

  const matricNo = row.matricNo.trim();
  if (matricNo === "") errors.push("missing matric number");

  const ca = checkRange("CA score", parseScore(row.caRaw), errors);
  const exam = checkRange("exam score", parseScore(row.examRaw), errors);
  let total = checkRange("total score", parseScore(row.totalRaw), errors);

  // Derive total from CA + exam when not supplied directly.
  if (total === null && ca !== null && exam !== null) {
    total = ca + exam;
    if (total > MAX_SCORE) {
      errors.push(`CA + exam = ${total}, exceeding ${MAX_SCORE}`);
    }
  }

  // If a total was supplied AND components exist, flag inconsistency.
  if (
    row.totalRaw !== "" &&
    ca !== null &&
    exam !== null &&
    !Number.isNaN(ca) &&
    !Number.isNaN(exam) &&
    total !== null &&
    Math.abs(ca + exam - total) > 0.01
  ) {
    errors.push(`total (${total}) ≠ CA + exam (${ca + exam})`);
  }

  if (total === null) {
    errors.push("no total score (provide a total, or both CA and exam)");
  }

  const grade =
    total !== null && !Number.isNaN(total) && total >= 0 && total <= MAX_SCORE
      ? gradeFromScore(total)
      : null;

  return { matricNo, caScore: ca, examScore: exam, totalScore: total, grade, errors };
}
