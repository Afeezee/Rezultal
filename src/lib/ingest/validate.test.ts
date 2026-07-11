import { describe, it, expect } from "vitest";
import { extractRow, validateRow } from "./validate";
import type { CanonicalField } from "./headerMatch";

const mapping: Record<CanonicalField, string | null> = {
  matric_no: "Matric",
  ca_score: "CA",
  exam_score: "Exam",
  total_score: "Total",
};

describe("extractRow", () => {
  it("pulls mapped columns from a raw row", () => {
    const raw = { Matric: "MAT001", CA: "25", Exam: "60", Total: "", Extra: "x" };
    expect(extractRow(raw, mapping)).toEqual({
      matricNo: "MAT001",
      caRaw: "25",
      examRaw: "60",
      totalRaw: "",
    });
  });
});

describe("validateRow — happy paths", () => {
  it("derives total from CA + exam and grades it", () => {
    const v = validateRow({ matricNo: "MAT001", caRaw: "25", examRaw: "60", totalRaw: "" });
    expect(v.errors).toEqual([]);
    expect(v.totalScore).toBe(85);
    expect(v.grade).toBe("A");
  });

  it("uses a supplied total directly", () => {
    const v = validateRow({ matricNo: "MAT002", caRaw: "", examRaw: "", totalRaw: "65" });
    expect(v.errors).toEqual([]);
    expect(v.totalScore).toBe(65);
    expect(v.grade).toBe("B");
  });
});

describe("validateRow — flags problems", () => {
  it("flags missing matric", () => {
    expect(validateRow({ matricNo: "", caRaw: "25", examRaw: "60", totalRaw: "" }).errors)
      .toContain("missing matric number");
  });

  it("flags non-numeric, negative, and out-of-range", () => {
    expect(validateRow({ matricNo: "M", caRaw: "abc", examRaw: "", totalRaw: "" }).errors)
      .toContain("CA score is not a number");
    expect(validateRow({ matricNo: "M", caRaw: "", examRaw: "-5", totalRaw: "" }).errors
      .some((e) => e.includes("negative"))).toBe(true);
    expect(validateRow({ matricNo: "M", caRaw: "", examRaw: "", totalRaw: "120" }).errors
      .some((e) => e.includes("exceeds"))).toBe(true);
  });

  it("flags CA+exam vs total inconsistency", () => {
    const v = validateRow({ matricNo: "M", caRaw: "25", examRaw: "60", totalRaw: "80" });
    expect(v.errors.some((e) => e.includes("≠"))).toBe(true);
  });

  it("flags a row with no scores at all", () => {
    const v = validateRow({ matricNo: "M", caRaw: "", examRaw: "", totalRaw: "" });
    expect(v.errors.some((e) => e.includes("no total score"))).toBe(true);
    expect(v.grade).toBeNull();
  });
});
