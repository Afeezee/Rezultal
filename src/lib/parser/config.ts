/**
 * Per-college parsing vocabulary. The parsing LOGIC is identical for every
 * college; only this vocabulary differs — so it lives as data (seeded into the
 * college_department_config table, and loadable from there), never as code.
 * Adding a college, or a newly-discovered spelling in a workbook, is data
 * entry, not a code change.
 */

export interface DepartmentConfig {
  /** canonical department code, e.g. "CPE" */
  code: string;
  name: string;
  /** sheet-name prefixes that mean this department, e.g. ["COMP"] */
  sheetPrefixes: string[];
  /** matric-number department codes, e.g. ["CE"] in U/25/CE/0643 */
  matricCodes: string[];
  /** every DEPARTMENT-column spelling seen in the wild, incl. typos */
  deptAliases: string[];
}

export interface CollegeConfig {
  code: string;
  name: string;
  departments: DepartmentConfig[];
}

/** Characterised from the real Engineering (RACOET) workbook. */
export const ENGINEERING: CollegeConfig = {
  code: "ENG",
  name: "College of Engineering",
  departments: [
    {
      code: "CPE",
      name: "Computer Engineering",
      sheetPrefixes: ["COMP", "CPE"],
      matricCodes: ["CE"],
      deptAliases: ["COMP ENGR", "COMPUTER ENGINEERING", "CPE", "COMP ENGINEERING"],
    },
    {
      code: "EEE",
      name: "Electrical and Electronics Engineering",
      sheetPrefixes: ["EEE"],
      matricCodes: ["EE"],
      deptAliases: ["ELECT ELECT", "EEE", "ELECTRICAL AND ELECTRONICS ENGINEERING", "ELECT ENGR"],
    },
    {
      code: "MEE",
      name: "Mechanical Engineering",
      sheetPrefixes: ["MEE"],
      matricCodes: ["ME"],
      deptAliases: ["MECH ENGR", "MEE", "MECHANICAL ENGINEERING", "MECH ENGINEERING"],
    },
  ],
};

/** Characterised from the real Science (RACONAS) workbook. */
export const SCIENCE: CollegeConfig = {
  code: "SCI",
  name: "College of Natural and Applied Sciences",
  departments: [
    {
      code: "BCH",
      name: "Biochemistry",
      sheetPrefixes: ["BCH"],
      matricCodes: ["BC"],
      deptAliases: ["BIOCHEMISTRY", "BCH"],
    },
    {
      code: "CSC",
      name: "Computer Science",
      sheetPrefixes: ["CSC"],
      matricCodes: ["CS"],
      deptAliases: ["COMPUTER SCIENCE", "CSC", "COMP SCI"],
    },
    {
      code: "ICH",
      name: "Industrial Chemistry",
      sheetPrefixes: ["ICH"],
      matricCodes: ["IC"],
      deptAliases: ["ICH", "INDUSTRIAL CHEMISTRY", "IND CHEM"],
    },
    {
      code: "MCB",
      name: "Microbiology",
      sheetPrefixes: ["MCB"],
      matricCodes: ["MB"],
      deptAliases: ["MICROBIOLOGY", "MICRBIOLOGY", "MCB"],
    },
  ],
};

/** The colleges already characterised; the other four follow once inspected. */
export const SEED_COLLEGES: CollegeConfig[] = [ENGINEERING, SCIENCE];

// ── lookup helpers ───────────────────────────────────────────────────────────

export function deptBySheetPrefix(
  config: CollegeConfig,
  prefix: string,
): DepartmentConfig | null {
  const p = prefix.trim().toUpperCase();
  return config.departments.find((d) => d.sheetPrefixes.includes(p)) ?? null;
}

export function deptByAlias(
  config: CollegeConfig,
  alias: string,
): DepartmentConfig | null {
  const a = alias.trim().toUpperCase();
  return (
    config.departments.find(
      (d) => d.deptAliases.includes(a) || d.code === a || d.name.toUpperCase() === a,
    ) ?? null
  );
}

export function deptByMatricCode(
  config: CollegeConfig,
  code: string,
): DepartmentConfig | null {
  const c = code.trim().toUpperCase();
  return config.departments.find((d) => d.matricCodes.includes(c)) ?? null;
}

/** All matric codes this college recognises (for correction suggestions). */
export function allMatricCodes(config: CollegeConfig): string[] {
  return config.departments.flatMap((d) => d.matricCodes);
}
