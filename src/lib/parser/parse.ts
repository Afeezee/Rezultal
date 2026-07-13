import * as XLSX from "xlsx";
import {
  deptByAlias,
  deptBySheetPrefix,
  type CollegeConfig,
  type DepartmentConfig,
} from "./config";
import {
  isValidMatric,
  normalizeMatric,
  suggestMatricCorrection,
  type MatricCorrection,
} from "./matric";

/**
 * Parser for the institutional semester workbook (RACOET/RACONAS template).
 * One workbook per college per semester; each sheet is a department-level
 * cohort with the fixed 11-column layout:
 *
 *   SN | MATRIC NO | LEVEL | NAMES | DEPARTMENT | SEMESTER | ATT | CA | EXAM | TOTAL | GRADE
 *
 * Two-phase use, same code path:
 *   - "identity" (Phase 1): only the identity block matters; score cells are
 *     usually empty.
 *   - "scores" (Phase 2): ATT/CA/EXAM are read and range-checked. The sheet's
 *     own TOTAL/GRADE are captured ONLY so the review screen can show
 *     "sheet said A / system computes B" — the app always recomputes them.
 *
 * Hard rule: flagged rows are NEVER dropped. Every problem is attached to its
 * exact sheet + row for a human to resolve on the review screen.
 */

export type ParsePhase = "identity" | "scores";

export interface ParsedRow {
  /** 1-based spreadsheet row number (header = row 1) */
  rowIndex: number;
  matricNo: string;
  name: string;
  /** always the sheet-name level (authoritative), echoed per row */
  level: number | null;
  /** canonical department code resolved from the DEPARTMENT cell, if any */
  departmentCode: string | null;
  semester: "first" | "second" | null;
  issues: string[];
  suggestedCorrection: MatricCorrection | null;
  // Phase 2 only (null when absent/blank):
  att: number | null;
  ca: number | null;
  exam: number | null;
  /** the sheet's own hand-typed values, for mismatch display only */
  sheetTotal: number | null;
  sheetGrade: string | null;
}

export interface ParsedSheet {
  sheetName: string;
  /** from the sheet name — authoritative for the whole cohort */
  department: DepartmentConfig | null;
  level: number | null;
  /** sheet-level problems (e.g. unrecognised sheet name) */
  issues: string[];
  rows: ParsedRow[];
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[];
}

// Score component maxima come from the calculation engine (single source of
// truth, confirmed with the exams office: ATT 10 + CA 20 + EXAM 70).
import { ATT_MAX, CA_MAX, EXAM_MAX } from "@/lib/grading/components";

const SHEET_NAME_RE = /^\s*([A-Z]+)[\s.]*(\d{3})\s*L?\s*$/i;

const COLS = {
  sn: 0,
  matric: 1,
  level: 2,
  name: 3,
  department: 4,
  semester: 5,
  att: 6,
  ca: 7,
  exam: 8,
  total: 9,
  grade: 10,
} as const;

function cellStr(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

/** "400", "400.0", 400.0 → 400; anything non-numeric → null. */
export function coerceLevel(v: unknown): number | null {
  const s = cellStr(v);
  if (s === "") return null;
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  const i = Math.round(n);
  return Math.abs(n - i) < 1e-9 ? i : null;
}

function coerceScore(
  v: unknown,
  label: string,
  max: number,
  issues: string[],
): number | null {
  const s = cellStr(v);
  if (s === "") return null;
  const n = Number(s);
  if (Number.isNaN(n)) {
    issues.push(`${label} is not a number ("${s}")`);
    return null;
  }
  if (n < 0 || n > max) {
    issues.push(`${label} out of range 0–${max} (${n})`);
  }
  return n;
}

function parseSemesterCell(v: unknown): "first" | "second" | null {
  const s = cellStr(v).toUpperCase();
  if (s.startsWith("FIRST") || s === "1") return "first";
  if (s.startsWith("SECOND") || s === "2") return "second";
  return null;
}

/** Parse one cohort sheet. Exported for targeted tests. */
export function parseSheet(
  sheetName: string,
  worksheet: XLSX.WorkSheet,
  config: CollegeConfig,
  phase: ParsePhase,
): ParsedSheet {
  const sheetIssues: string[] = [];

  // Sheet name → department + level (authoritative for the cohort).
  const nameMatch = sheetName.match(SHEET_NAME_RE);
  let department: DepartmentConfig | null = null;
  let level: number | null = null;
  if (nameMatch) {
    department = deptBySheetPrefix(config, nameMatch[1]);
    level = Number(nameMatch[2]);
    if (!department) {
      sheetIssues.push(`unrecognised sheet prefix "${nameMatch[1]}"`);
    }
  } else {
    sheetIssues.push(`sheet name "${sheetName}" doesn't look like a cohort (expected e.g. "COMP 300L")`);
  }

  // Read EVERY row to the sheet's end — interior blank rows are real in these
  // files (COMP 400L resumes at SN 17 after two gaps), so we must never stop
  // at the first empty row. blankrows:true + our own emptiness check keeps
  // row indexes aligned with the actual spreadsheet rows.
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });

  const rows: ParsedRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i] ?? [];
    const matricRaw = cellStr(r[COLS.matric]);
    const nameRaw = cellStr(r[COLS.name]);
    // A row exists if it has a matric or a name; pure blanks are skipped.
    if (matricRaw === "" && nameRaw === "") continue;

    const issues: string[] = [];
    let suggestedCorrection: MatricCorrection | null = null;

    const matricNo = normalizeMatric(matricRaw);
    if (matricRaw === "") {
      issues.push("missing matric number");
    } else if (!isValidMatric(matricNo, config)) {
      issues.push(`malformed matric "${matricRaw}"`);
      suggestedCorrection = suggestMatricCorrection(matricRaw, config);
    }

    if (nameRaw === "") issues.push("missing name");

    // Row-level LEVEL is informational; the sheet name wins (repeat students
    // legitimately carry a different matric year). Flag only the unreadable.
    const rowLevel = coerceLevel(r[COLS.level]);
    if (cellStr(r[COLS.level]) !== "" && rowLevel === null) {
      issues.push(`unreadable level "${cellStr(r[COLS.level])}"`);
    }

    const deptCell = cellStr(r[COLS.department]);
    let departmentCode: string | null = null;
    if (deptCell !== "") {
      const resolved = deptByAlias(config, deptCell);
      if (resolved) departmentCode = resolved.code;
      else issues.push(`unknown department spelling "${deptCell}"`);
    }

    const semester = parseSemesterCell(r[COLS.semester]);
    if (cellStr(r[COLS.semester]) !== "" && semester === null) {
      issues.push(`unreadable semester "${cellStr(r[COLS.semester])}"`);
    }

    let att: number | null = null;
    let ca: number | null = null;
    let exam: number | null = null;
    let sheetTotal: number | null = null;
    let sheetGrade: string | null = null;
    if (phase === "scores") {
      att = coerceScore(r[COLS.att], "ATT", ATT_MAX, issues);
      ca = coerceScore(r[COLS.ca], "CA", CA_MAX, issues);
      exam = coerceScore(r[COLS.exam], "EXAM", EXAM_MAX, issues);
      const t = cellStr(r[COLS.total]);
      sheetTotal = t === "" || Number.isNaN(Number(t)) ? null : Number(t);
      sheetGrade = cellStr(r[COLS.grade]) || null;
    }

    rows.push({
      rowIndex: i + 1,
      matricNo,
      name: nameRaw,
      level,
      departmentCode,
      semester,
      issues,
      suggestedCorrection,
      att,
      ca,
      exam,
      sheetTotal,
      sheetGrade,
    });
  }

  return { sheetName, department, level, issues: sheetIssues, rows };
}

/** Parse a whole workbook (every sheet). */
export function parseWorkbook(
  data: Buffer | ArrayBuffer,
  config: CollegeConfig,
  phase: ParsePhase,
): ParsedWorkbook {
  const wb = XLSX.read(data, { type: data instanceof ArrayBuffer ? "array" : "buffer" });
  return {
    sheets: wb.SheetNames.map((name) =>
      parseSheet(name, wb.Sheets[name], config, phase),
    ),
  };
}
