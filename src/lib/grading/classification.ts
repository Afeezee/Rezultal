// Honours classification from CGPA on the 5.0 scale. Values match the
// `classification` DB enum exactly.

export type Classification =
  | "first_class"
  | "second_class_upper"
  | "second_class_lower"
  | "third_class"
  | "pass"
  | "fail";

export interface ClassificationBand {
  classification: Classification;
  /** Inclusive lower bound of CGPA. */
  min: number;
  label: string;
}

// Ordered highest → lowest.
export const CLASSIFICATION_BANDS: readonly ClassificationBand[] = [
  { classification: "first_class", min: 4.5, label: "First Class" },
  { classification: "second_class_upper", min: 3.5, label: "Second Class Upper" },
  { classification: "second_class_lower", min: 2.4, label: "Second Class Lower" },
  { classification: "third_class", min: 1.5, label: "Third Class" },
  { classification: "pass", min: 1.0, label: "Pass" },
  { classification: "fail", min: 0, label: "Fail" },
] as const;

/** Classify a CGPA (0.00–5.00). Throws if out of range. */
export function classify(cgpa: number): Classification {
  if (typeof cgpa !== "number" || Number.isNaN(cgpa) || cgpa < 0 || cgpa > 5) {
    throw new RangeError(`cgpa must be a number in [0, 5], got ${cgpa}`);
  }
  for (const band of CLASSIFICATION_BANDS) {
    if (cgpa >= band.min) return band.classification;
  }
  throw new Error("no classification band matched");
}

/** Human-readable label for a CGPA. */
export function classificationLabel(cgpa: number): string {
  const c = classify(cgpa);
  return CLASSIFICATION_BANDS.find((b) => b.classification === c)!.label;
}
