import { describe, it, expect } from "vitest";
import {
  bandFromScore,
  gradeFromScore,
  pointFromScore,
  pointFromGrade,
  isPass,
  PASS_MARK,
} from "./scale";

describe("gradeFromScore — boundaries", () => {
  const cases: [number, string, number][] = [
    [100, "A", 5],
    [70, "A", 5],
    [69, "B", 4],
    [60, "B", 4],
    [59, "C", 3],
    [50, "C", 3],
    [49, "D", 2],
    [45, "D", 2],
    [44, "E", 1],
    [40, "E", 1],
    [39, "F", 0],
    [0, "F", 0],
  ];
  for (const [score, grade, point] of cases) {
    it(`score ${score} → ${grade} (${point})`, () => {
      expect(gradeFromScore(score)).toBe(grade);
      expect(pointFromScore(score)).toBe(point);
      expect(bandFromScore(score).grade).toBe(grade);
    });
  }
});

describe("pointFromGrade", () => {
  it("maps each grade to its point", () => {
    expect(pointFromGrade("A")).toBe(5);
    expect(pointFromGrade("C")).toBe(3);
    expect(pointFromGrade("F")).toBe(0);
  });
});

describe("isPass", () => {
  it(`pass mark is ${PASS_MARK}`, () => {
    expect(isPass(40)).toBe(true);
    expect(isPass(39.99)).toBe(false);
    expect(isPass(100)).toBe(true);
    expect(isPass(0)).toBe(false);
  });
});

describe("out-of-range scores throw", () => {
  it("rejects > 100, < 0, NaN", () => {
    expect(() => gradeFromScore(101)).toThrow(RangeError);
    expect(() => gradeFromScore(-1)).toThrow(RangeError);
    expect(() => gradeFromScore(Number.NaN)).toThrow(RangeError);
  });
});
