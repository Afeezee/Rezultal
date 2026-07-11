import { describe, it, expect } from "vitest";
import {
  computeGpa,
  computeCgpa,
  qualityPoints,
  round2,
  gradedFromScore,
  gradedFromGrade,
  type GradedCourse,
} from "./gpa";

describe("round2", () => {
  it("rounds half-up to 2 dp without float drift", () => {
    expect(round2(2.625)).toBe(2.63);
    expect(round2(3.11111)).toBe(3.11);
    expect(round2(2.005)).toBe(2.01);
    expect(round2(5)).toBe(5);
  });
});

describe("computeGpa — known answers", () => {
  it("weighted mean of grade points by credit units", () => {
    // 3×5 + 3×4 + 2×3 + 2×1 = 15+12+6+2 = 35 over 10 CU → 3.5
    const courses: GradedCourse[] = [
      { creditUnits: 3, gradePoint: 5 },
      { creditUnits: 3, gradePoint: 4 },
      { creditUnits: 2, gradePoint: 3 },
      { creditUnits: 2, gradePoint: 1 },
    ];
    expect(computeGpa(courses)).toBe(3.5);
  });

  it("credit-weighting matters (heavier course dominates)", () => {
    // 6×5 + 1×0 = 30 over 7 → 4.29 (not the unweighted 2.5)
    expect(
      computeGpa([
        { creditUnits: 6, gradePoint: 5 },
        { creditUnits: 1, gradePoint: 0 },
      ]),
    ).toBe(4.29);
  });

  it("all-A gives 5.0, all-F gives 0.0", () => {
    expect(computeGpa([{ creditUnits: 3, gradePoint: 5 }])).toBe(5);
    expect(computeGpa([{ creditUnits: 3, gradePoint: 0 }])).toBe(0);
  });

  it("empty course list → 0", () => {
    expect(computeGpa([])).toBe(0);
  });
});

describe("computeCgpa — cumulative across semesters", () => {
  it("combines all courses with the same weighted formula", () => {
    const sem1: GradedCourse[] = [
      { creditUnits: 3, gradePoint: 5 },
      { creditUnits: 3, gradePoint: 4 },
      { creditUnits: 2, gradePoint: 3 },
      { creditUnits: 2, gradePoint: 1 },
    ]; // 35 / 10
    const sem2: GradedCourse[] = [
      { creditUnits: 3, gradePoint: 5 },
      { creditUnits: 3, gradePoint: 2 },
      { creditUnits: 2, gradePoint: 0 },
    ]; // 21 / 8
    // Cumulative: 56 / 18 = 3.111… → 3.11
    expect(computeCgpa([...sem1, ...sem2])).toBe(3.11);
  });
});

describe("qualityPoints & validation", () => {
  it("computes cu × gp", () => {
    expect(qualityPoints({ creditUnits: 3, gradePoint: 4 })).toBe(12);
  });
  it("rejects non-positive or non-integer credit units", () => {
    expect(() => qualityPoints({ creditUnits: 0, gradePoint: 4 })).toThrow();
    expect(() => qualityPoints({ creditUnits: 2.5, gradePoint: 4 })).toThrow();
  });
  it("rejects grade points outside [0,5]", () => {
    expect(() => qualityPoints({ creditUnits: 2, gradePoint: 6 })).toThrow();
  });
});

describe("graded constructors", () => {
  it("gradedFromScore uses the scale", () => {
    expect(gradedFromScore(3, 75)).toEqual({ creditUnits: 3, gradePoint: 5 });
    expect(gradedFromScore(2, 42)).toEqual({ creditUnits: 2, gradePoint: 1 });
  });
  it("gradedFromGrade uses the scale", () => {
    expect(gradedFromGrade(3, "B")).toEqual({ creditUnits: 3, gradePoint: 4 });
  });
  it("end-to-end: raw scores → GPA", () => {
    const courses = [
      gradedFromScore(3, 75), // A
      gradedFromScore(3, 62), // B
      gradedFromScore(2, 55), // C
      gradedFromScore(2, 42), // E
    ];
    expect(computeGpa(courses)).toBe(3.5);
  });
});
