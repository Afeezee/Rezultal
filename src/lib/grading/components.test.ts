import { describe, it, expect } from "vitest";
import { computeScore, totalFromComponents } from "./components";

describe("totalFromComponents", () => {
  it("sums ATT + CA + EXAM", () => {
    expect(totalFromComponents({ att: 8, ca: 15, exam: 50 })).toBe(73);
    expect(totalFromComponents({ att: 10, ca: 20, exam: 70 })).toBe(100);
    expect(totalFromComponents({ att: 0, ca: 0, exam: 0 })).toBe(0);
  });

  it("rejects out-of-range components", () => {
    expect(() => totalFromComponents({ att: 11, ca: 10, exam: 40 })).toThrow(/ATT/);
    expect(() => totalFromComponents({ att: 5, ca: 21, exam: 40 })).toThrow(/CA/);
    expect(() => totalFromComponents({ att: 5, ca: 10, exam: 71 })).toThrow(/EXAM/);
    expect(() => totalFromComponents({ att: -1, ca: 10, exam: 40 })).toThrow(/ATT/);
    expect(() => totalFromComponents({ att: Number.NaN, ca: 10, exam: 40 })).toThrow(/ATT/);
  });
});

describe("computeScore — known answers on the confirmed NUC scale", () => {
  const cases: [number, number, number, number, string][] = [
    [10, 20, 70, 100, "A"],
    [8, 15, 50, 73, "A"],
    [7, 13, 45, 65, "B"],
    [5, 12, 38, 55, "C"],
    [5, 10, 30, 45, "D"],
    [4, 8, 30, 42, "E"],
    [2, 5, 20, 27, "F"],
  ];
  for (const [att, ca, exam, total, grade] of cases) {
    it(`${att}+${ca}+${exam} → ${total} (${grade})`, () => {
      expect(computeScore({ att, ca, exam })).toEqual({ total, grade });
    });
  }
});
