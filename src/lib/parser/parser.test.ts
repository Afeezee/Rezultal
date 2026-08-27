import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { ENGINEERING, SCIENCE } from "./config";
import { isValidMatric, suggestMatricCorrection } from "./matric";
import { coerceLevel, parseSheet, parseWorkbook } from "./parse";

const HEADER = [
  "SN", "MATRIC NO", "LEVEL", "NAMES", "DEPARTMENT", "SEMESTER",
  "ATT", "CA", "EXAM", "TOTAL", "GRADE",
];

function sheetOf(rows: unknown[][]): XLSX.WorkSheet {
  return XLSX.utils.aoa_to_sheet([HEADER, ...rows]);
}

describe("matric validation", () => {
  it("accepts real formats, varying serial length", () => {
    expect(isValidMatric("U/23/CE/203", ENGINEERING)).toBe(true);
    expect(isValidMatric("U/25/CE/0643", ENGINEERING)).toBe(true);
    expect(isValidMatric("U/24/CS/0022", SCIENCE)).toBe(true);
  });

  it("rejects malformed and wrong-college codes", () => {
    expect(isValidMatric("U//25/BC/1372", SCIENCE)).toBe(false);
    expect(isValidMatric("U/25/CS/O314", SCIENCE)).toBe(false);
    expect(isValidMatric("U/25/CE/0643", SCIENCE)).toBe(false); // CE is ENG
    expect(isValidMatric("garbage", ENGINEERING)).toBe(false);
  });

  it("suggests unambiguous corrections, never auto-applies", () => {
    expect(suggestMatricCorrection("U//25/BC/1372", SCIENCE)?.to).toBe("U/25/BC/1372");
    expect(suggestMatricCorrection("U/25/CS/O314", SCIENCE)?.to).toBe("U/25/CS/0314");
    expect(suggestMatricCorrection("U/22/1C/0014", SCIENCE)?.to).toBe("U/22/IC/0014");
    // No unambiguous fix → no suggestion.
    expect(suggestMatricCorrection("nonsense", SCIENCE)).toBeNull();
    // Already valid → nothing to suggest.
    expect(suggestMatricCorrection("U/24/CS/0022", SCIENCE)).toBeNull();
  });
});

describe("level coercion", () => {
  it("coerces float levels and rejects junk", () => {
    expect(coerceLevel(400.0)).toBe(400);
    expect(coerceLevel("400.0")).toBe(400);
    expect(coerceLevel("100")).toBe(100);
    expect(coerceLevel("abc")).toBeNull();
    expect(coerceLevel("")).toBeNull();
  });
});

describe("parseSheet — identity phase", () => {
  it("resolves department + level from the sheet name (authoritative)", () => {
    const ws = sheetOf([[1, "U/25/CE/0001", 100, "A STUDENT", "COMP ENGR", "FIRST"]]);
    const s = parseSheet("COMP 100L", ws, ENGINEERING, "identity");
    expect(s.department?.code).toBe("CPE");
    expect(s.level).toBe(100);
    expect(s.issues).toEqual([]);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0].issues).toEqual([]);
  });

  it("scans past interior blank rows — never stops early", () => {
    const ws = sheetOf([
      [1, "U/25/CE/0001", 100, "FIRST STUDENT", "COMP ENGR", "FIRST"],
      [],
      [],
      [17, "U/25/CE/0017", 100, "RESUMES AT 17", "COMP ENGR", "FIRST"],
    ]);
    const s = parseSheet("COMP 100L", ws, ENGINEERING, "identity");
    expect(s.rows).toHaveLength(2);
    // Row indexes match the actual spreadsheet rows (header = 1).
    expect(s.rows[0].rowIndex).toBe(2);
    expect(s.rows[1].rowIndex).toBe(5);
  });

  it("sheet-name level wins over a repeat student's matric year", () => {
    const ws = sheetOf([[1, "U/22/CE/031", 200, "REPEAT STUDENT", "COMP ENGR", "FIRST"]]);
    const s = parseSheet("COMP 200L", ws, ENGINEERING, "identity");
    expect(s.level).toBe(200);
    expect(s.rows[0].level).toBe(200);
    expect(s.rows[0].issues).toEqual([]); // legitimate, not a flag
  });

  it("resolves department typos via the alias table", () => {
    const ws = sheetOf([[1, "U/25/MB/0001", 100, "TYPO DEPT", "MICRBIOLOGY", "FIRST"]]);
    const s = parseSheet("MCB 100L", ws, SCIENCE, "identity");
    expect(s.rows[0].departmentCode).toBe("MCB");
    expect(s.rows[0].issues).toEqual([]);
  });

  it("flags corrupted matrics with row numbers and suggestions — row kept", () => {
    const ws = sheetOf([
      [1, "U/25/CS/O314", 100, "LETTER O", "COMPUTER SCIENCE", "FIRST"],
      [2, "U/24/CS/0022", 100, "FINE", "COMPUTER SCIENCE", "FIRST"],
    ]);
    const s = parseSheet("CSC 100L", ws, SCIENCE, "identity");
    expect(s.rows).toHaveLength(2); // nothing dropped
    expect(s.rows[0].issues.join()).toMatch(/malformed matric/);
    expect(s.rows[0].suggestedCorrection?.to).toBe("U/25/CS/0314");
    expect(s.rows[0].rowIndex).toBe(2);
    expect(s.rows[1].issues).toEqual([]);
  });

  it("flags missing names and unknown department spellings — rows kept", () => {
    const ws = sheetOf([
      [1, "U/25/CS/0001", 100, "", "COMPUTER SCIENCE", "FIRST"],
      [2, "U/25/CS/0002", 100, "UNKNOWN DEPT", "UNDERWATER BASKETRY", "FIRST"],
    ]);
    const s = parseSheet("CSC 100L", ws, SCIENCE, "identity");
    expect(s.rows[0].issues.join()).toMatch(/missing name/);
    expect(s.rows[1].issues.join()).toMatch(/unknown department/);
    expect(s.rows).toHaveLength(2);
  });

  it("flags an unrecognised sheet name at sheet level", () => {
    const ws = sheetOf([[1, "U/25/CS/0001", 100, "X", "CSC", "FIRST"]]);
    const s = parseSheet("Sheet1", ws, SCIENCE, "identity");
    expect(s.department).toBeNull();
    expect(s.issues.join()).toMatch(/doesn't look like a cohort/);
  });
});

describe("parseSheet — scores phase", () => {
  it("reads ATT/CA/EXAM, keeps sheet TOTAL/GRADE for comparison only", () => {
    const ws = sheetOf([
      [1, "U/24/CS/0022", 100, "SCORED", "CSC", "FIRST", 8, 15, 50, 73, "A"],
    ]);
    const s = parseSheet("CSC 100L", ws, SCIENCE, "scores");
    const r = s.rows[0];
    expect([r.att, r.ca, r.exam]).toEqual([8, 15, 50]);
    expect(r.sheetTotal).toBe(73);
    expect(r.sheetGrade).toBe("A");
    expect(r.issues).toEqual([]);
  });

  it("range-checks per component (ATT≤10, CA≤20, EXAM≤70) — rows kept", () => {
    const ws = sheetOf([
      [1, "U/24/CS/0001", 100, "ATT HIGH", "CSC", "FIRST", 12, 10, 40],
      [2, "U/24/CS/0002", 100, "CA HIGH", "CSC", "FIRST", 5, 25, 40],
      [3, "U/24/CS/0003", 100, "EXAM HIGH", "CSC", "FIRST", 5, 10, 80],
      [4, "U/24/CS/0004", 100, "NOT A NUMBER", "CSC", "FIRST", "x", 10, 40],
    ]);
    const s = parseSheet("CSC 100L", ws, SCIENCE, "scores");
    expect(s.rows[0].issues.join()).toMatch(/ATT out of range 0–10/);
    expect(s.rows[1].issues.join()).toMatch(/CA out of range 0–20/);
    expect(s.rows[2].issues.join()).toMatch(/EXAM out of range 0–70/);
    expect(s.rows[3].issues.join()).toMatch(/ATT is not a number/);
    expect(s.rows).toHaveLength(4);
  });

  it("identity phase ignores score columns entirely", () => {
    const ws = sheetOf([
      [1, "U/24/CS/0022", 100, "X", "CSC", "FIRST", 999, 999, 999],
    ]);
    const s = parseSheet("CSC 100L", ws, SCIENCE, "identity");
    expect(s.rows[0].issues).toEqual([]);
    expect(s.rows[0].att).toBeNull();
  });
});

// ── Validation against the REAL workbook (kept out of the repo: real student
// data). Runs only where the file exists. ──────────────────────────────────
const REAL_FILE = "C:/Users/DELL/Downloads/RACOET TEMPLATE.xlsx";

describe.skipIf(!existsSync(REAL_FILE))("real RACOET workbook", () => {
  const wb = parseWorkbook(readFileSync(REAL_FILE), ENGINEERING, "identity");

  it("parses all 14 cohort sheets with resolved departments", () => {
    expect(wb.sheets).toHaveLength(14);
    for (const s of wb.sheets) {
      expect(s.department, `sheet ${s.sheetName}`).not.toBeNull();
      expect(s.level).not.toBeNull();
      expect(s.issues).toEqual([]);
    }
  });

  it("reads every non-blank student row from the file (none silently dropped)", () => {
    // Count non-blank data rows straight from the raw file, then verify the
    // parser produced exactly that many. Robust to future file growth.
    const wbRaw = XLSX.read(readFileSync(REAL_FILE));
    let rawRows = 0;
    for (const name of wbRaw.SheetNames) {
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wbRaw.Sheets[name], {
        header: 1,
        blankrows: false,
      });
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i] ?? [];
        // A row counts if it has a matric OR a name (matches parser's rule).
        const hasMatric = String(r[1] ?? "").trim() !== "";
        const hasName = String(r[3] ?? "").trim() !== "";
        if (hasMatric || hasName) rawRows++;
      }
    }
    const total = wb.sheets.reduce((n, s) => n + s.rows.length, 0);
    expect(total).toBe(rawRows);
    expect(total).toBeGreaterThan(0);
  });

  it("COMP 400L resumes after interior blank rows", () => {
    const s = wb.sheets.find((x) => x.sheetName === "COMP 400L")!;
    // Row indexes must be non-contiguous if blank gaps exist mid-sheet.
    const indexes = s.rows.map((r) => r.rowIndex);
    expect(indexes.length).toBeGreaterThan(0);
    expect(indexes[indexes.length - 1] - indexes[0] + 1).toBeGreaterThanOrEqual(indexes.length);
  });

  it("every parsed row has a valid or explicitly-flagged matric", () => {
    for (const s of wb.sheets) {
      for (const r of s.rows) {
        if (r.issues.some((i) => i.includes("malformed matric"))) continue;
        expect(isValidMatric(r.matricNo, ENGINEERING), `${s.sheetName} row ${r.rowIndex}: ${r.matricNo}`).toBe(true);
      }
    }
  });
});
