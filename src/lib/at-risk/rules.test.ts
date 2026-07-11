import { describe, it, expect } from "vitest";
import { assessAtRisk, type CgpaPoint } from "./rules";

const hist = (...cgpas: number[]): CgpaPoint[] =>
  cgpas.map((cgpa, i) => ({
    session: `202${i}/202${i + 1}`,
    semester: i % 2 === 0 ? "first" : "second",
    cgpa,
  }));

describe("assessAtRisk", () => {
  it("flags a CGPA drop beyond the threshold", () => {
    const r = assessAtRisk({ cgpaHistory: hist(4.0, 3.2), coursesBelowPass: 0 });
    expect(r.atRisk).toBe(true);
    expect(r.reasons[0]).toMatch(/dropped/);
  });

  it("does not flag a small dip", () => {
    const r = assessAtRisk({ cgpaHistory: hist(4.0, 3.7), coursesBelowPass: 0 });
    expect(r.atRisk).toBe(false);
  });

  it("flags two or more failed courses", () => {
    const r = assessAtRisk({ cgpaHistory: hist(3.5), coursesBelowPass: 2 });
    expect(r.atRisk).toBe(true);
    expect(r.reasons.some((x) => x.includes("below the pass mark"))).toBe(true);
  });

  it("flags a persistently low CGPA even without a drop", () => {
    const r = assessAtRisk({ cgpaHistory: hist(1.4), coursesBelowPass: 0 });
    expect(r.atRisk).toBe(true);
    expect(r.reasons.some((x) => x.includes("at/below"))).toBe(true);
  });

  it("clears a healthy student", () => {
    const r = assessAtRisk({ cgpaHistory: hist(3.5, 3.8), coursesBelowPass: 1 });
    expect(r.atRisk).toBe(false);
    expect(r.reasons).toEqual([]);
  });

  it("can report multiple reasons at once", () => {
    const r = assessAtRisk({ cgpaHistory: hist(2.1, 1.4), coursesBelowPass: 3 });
    expect(r.reasons.length).toBeGreaterThanOrEqual(2);
  });
});
