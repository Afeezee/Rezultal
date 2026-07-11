import { describe, it, expect } from "vitest";
import { matchHeaders, normalizeHeader } from "./headerMatch";

describe("normalizeHeader", () => {
  it("lowercases and strips non-alphanumerics", () => {
    expect(normalizeHeader("Matric No.")).toBe("matricno");
    expect(normalizeHeader("C.A (30)")).toBe("ca30");
  });
});

describe("matchHeaders — clean headers", () => {
  it("resolves the canonical layout", () => {
    const r = matchHeaders(["Matric No", "CA", "Exam Score", "Total"]);
    expect(r.mapping.matric_no).toBe("Matric No");
    expect(r.mapping.ca_score).toBe("CA");
    expect(r.mapping.exam_score).toBe("Exam Score");
    expect(r.mapping.total_score).toBe("Total");
    expect(r.unresolved).toEqual([]);
  });

  it("resolves alternative vocabulary", () => {
    const r = matchHeaders([
      "Reg Number",
      "Continuous Assessment",
      "Examination",
      "Aggregate",
    ]);
    expect(r.mapping.matric_no).toBe("Reg Number");
    expect(r.mapping.ca_score).toBe("Continuous Assessment");
    expect(r.mapping.exam_score).toBe("Examination");
    expect(r.mapping.total_score).toBe("Aggregate");
  });
});

describe("matchHeaders — ambiguity & gaps", () => {
  it("leaves unrecognized fields unresolved", () => {
    const r = matchHeaders(["Name", "Remark"]);
    expect(r.mapping.matric_no).toBeNull();
    expect(r.unresolved).toContain("matric_no");
    expect(r.unresolved).toContain("ca_score");
  });

  it("assigns each header to at most one field", () => {
    // Two matric-ish headers; only one should win matric_no.
    const r = matchHeaders(["Matric No", "Matric Number", "CA", "Exam"]);
    const assignedHeaders = Object.values(r.mapping).filter(Boolean);
    expect(new Set(assignedHeaders).size).toBe(assignedHeaders.length);
    expect(r.mapping.matric_no).not.toBeNull();
  });
});
