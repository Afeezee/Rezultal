import { describe, it, expect } from "vitest";
import { computeAggregate, meanDelta, type ScoreDatum } from "./compute";

const data: ScoreDatum[] = [
  { totalScore: 85, grade: "A" },
  { totalScore: 62, grade: "B" },
  { totalScore: 55, grade: "C" },
  { totalScore: 42, grade: "E" },
  { totalScore: 30, grade: "F" },
];

describe("computeAggregate", () => {
  it("computes mean, pass rate, and grade distribution", () => {
    const a = computeAggregate(data);
    expect(a.count).toBe(5);
    // (85+62+55+42+30)/5 = 54.8
    expect(a.meanScore).toBe(54.8);
    // 4 of 5 at/above 40 → 80%
    expect(a.passRate).toBe(80);
    expect(a.gradeDistribution).toEqual({ A: 1, B: 1, C: 1, D: 0, E: 1, F: 1 });
  });

  it("returns nulls (not zeros) for empty input", () => {
    const a = computeAggregate([]);
    expect(a.count).toBe(0);
    expect(a.meanScore).toBeNull();
    expect(a.passRate).toBeNull();
    expect(a.gradeDistribution).toEqual({ A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 });
  });

  it("100% pass when all pass", () => {
    expect(
      computeAggregate([
        { totalScore: 40, grade: "E" },
        { totalScore: 90, grade: "A" },
      ]).passRate,
    ).toBe(100);
  });
});

describe("meanDelta", () => {
  it("signed difference or null", () => {
    expect(meanDelta(54.8, 50)).toBe(4.8);
    expect(meanDelta(50, 54.8)).toBe(-4.8);
    expect(meanDelta(50, null)).toBeNull();
    expect(meanDelta(null, 50)).toBeNull();
  });
});
