import { describe, it, expect } from "vitest";
import {
  matchRows,
  normalizeMatric,
  type EnrolmentCandidate,
} from "./matching";

describe("normalizeMatric", () => {
  it("uppercases and strips whitespace", () => {
    expect(normalizeMatric("  mat 001 ")).toBe("MAT001");
  });
});

const lookup = new Map<string, EnrolmentCandidate[]>([
  ["MAT001", [{ studentId: "s1", enrolmentId: "e1", studentName: "Alice" }]],
  ["MAT002", [{ studentId: "s2", enrolmentId: "e2", studentName: "Bob" }]],
  ["MAT003", [
    { studentId: "s3", enrolmentId: "e3" },
    { studentId: "s3b", enrolmentId: "e3b" },
  ]],
]);

describe("matchRows", () => {
  it("classifies matched / unmatched / ambiguous", () => {
    const out = matchRows(
      [
        { rowIndex: 0, matricNo: "MAT001" },
        { rowIndex: 1, matricNo: "MAT999" },
        { rowIndex: 2, matricNo: "MAT003" },
      ],
      lookup,
    );
    expect(out[0].status).toBe("matched");
    expect(out[0].studentId).toBe("s1");
    expect(out[0].studentName).toBe("Alice");
    expect(out[1].status).toBe("unmatched");
    expect(out[2].status).toBe("ambiguous");
    expect(out[2].studentId).toBeNull();
  });

  it("normalizes matric before lookup", () => {
    const out = matchRows([{ rowIndex: 0, matricNo: " mat001 " }], lookup);
    expect(out[0].status).toBe("matched");
  });

  it("flags duplicate matric numbers within the file", () => {
    const out = matchRows(
      [
        { rowIndex: 0, matricNo: "MAT001" },
        { rowIndex: 1, matricNo: "MAT001" },
        { rowIndex: 2, matricNo: "MAT002" },
      ],
      lookup,
    );
    expect(out[0].duplicateInFile).toBe(true);
    expect(out[1].duplicateInFile).toBe(true);
    expect(out[2].duplicateInFile).toBe(false);
  });

  it("flags enrolments that already have a score", () => {
    const out = matchRows(
      [{ rowIndex: 0, matricNo: "MAT001" }],
      lookup,
      new Set(["e1"]),
    );
    expect(out[0].alreadyHasScore).toBe(true);
  });
});
