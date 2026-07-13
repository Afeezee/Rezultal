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

/**
 * College of Law. Best-guess department shape (single LL.B programme, as is
 * typical for a young private Nigerian law faculty) — NOT yet characterised
 * against a real workbook. Sheet prefixes/aliases should be corrected once a
 * real LAW workbook is inspected (see FEATURES.md → "Not yet characterised").
 */
export const LAW: CollegeConfig = {
  code: "LAW",
  name: "College of Law",
  departments: [
    {
      code: "LAW",
      name: "Law",
      sheetPrefixes: ["LAW"],
      matricCodes: ["LW", "LA"],
      deptAliases: ["LAW", "PRIVATE AND PROPERTY LAW", "PUBLIC AND INTERNATIONAL LAW"],
    },
  ],
};

/**
 * College of Environmental Design and Management. Best-guess department
 * shape (typical Nigerian EDM/environmental-sciences faculty) — NOT yet
 * characterised against a real workbook.
 */
export const EDM: CollegeConfig = {
  code: "EDM",
  name: "College of Environmental Design and Management",
  departments: [
    {
      code: "ARC",
      name: "Architecture",
      sheetPrefixes: ["ARC"],
      matricCodes: ["AR"],
      deptAliases: ["ARCHITECTURE", "ARC"],
    },
    {
      code: "ESM",
      name: "Estate Management",
      sheetPrefixes: ["ESM"],
      matricCodes: ["ES"],
      deptAliases: ["ESTATE MANAGEMENT", "ESM", "ESTATE MGT"],
    },
    {
      code: "URP",
      name: "Urban and Regional Planning",
      sheetPrefixes: ["URP"],
      matricCodes: ["UP"],
      deptAliases: ["URBAN AND REGIONAL PLANNING", "URP", "URBAN & REGIONAL PLANNING"],
    },
    {
      code: "QTS",
      name: "Quantity Surveying",
      sheetPrefixes: ["QTS"],
      matricCodes: ["QS"],
      deptAliases: ["QUANTITY SURVEYING", "QTS", "QUANTITY SURVEY"],
    },
  ],
};

/**
 * College of Management Sciences. Best-guess department shape (typical
 * Nigerian management-sciences faculty) — NOT yet characterised against a
 * real workbook.
 */
export const MANAGEMENT: CollegeConfig = {
  code: "MGT",
  name: "College of Management",
  departments: [
    {
      code: "ACC",
      name: "Accounting",
      sheetPrefixes: ["ACC"],
      matricCodes: ["AC"],
      deptAliases: ["ACCOUNTING", "ACC", "ACCOUNTANCY"],
    },
    {
      code: "BAM",
      name: "Business Administration",
      sheetPrefixes: ["BAM", "BUS"],
      matricCodes: ["BA"],
      deptAliases: ["BUSINESS ADMINISTRATION", "BAM", "BUS ADMIN"],
    },
    {
      code: "ECO",
      name: "Economics",
      sheetPrefixes: ["ECO"],
      matricCodes: ["EC"],
      deptAliases: ["ECONOMICS", "ECO"],
    },
    {
      code: "BFN",
      name: "Banking and Finance",
      sheetPrefixes: ["BFN"],
      matricCodes: ["BF"],
      deptAliases: ["BANKING AND FINANCE", "BFN", "BANKING & FINANCE"],
    },
  ],
};

/**
 * College of Health Sciences. Best-guess department shape (a non-clinical
 * health-sciences faculty, as is typical before a teaching hospital exists)
 * — NOT yet characterised against a real workbook.
 */
export const HEALTH_SCIENCES: CollegeConfig = {
  code: "HSC",
  name: "College of Health Sciences",
  departments: [
    {
      code: "NSC",
      name: "Nursing Science",
      sheetPrefixes: ["NSC", "NUR"],
      matricCodes: ["NS"],
      deptAliases: ["NURSING SCIENCE", "NSC", "NURSING"],
    },
    {
      code: "PBH",
      name: "Public Health",
      sheetPrefixes: ["PBH"],
      matricCodes: ["PH"],
      deptAliases: ["PUBLIC HEALTH", "PBH"],
    },
    {
      code: "MLS",
      name: "Medical Laboratory Science",
      sheetPrefixes: ["MLS"],
      matricCodes: ["ML"],
      deptAliases: ["MEDICAL LABORATORY SCIENCE", "MLS", "MED LAB SCIENCE"],
    },
  ],
};

/**
 * All six colleges. ENG/SCI are characterised against real workbooks;
 * LAW/EDM/MGT/HSC are seeded with best-guess departments so the college
 * itself is immediately selectable everywhere (workbook import, course
 * catalogue, assignments, user management) — their department vocabulary
 * should be corrected once a real workbook for each is inspected.
 */
export const SEED_COLLEGES: CollegeConfig[] = [ENGINEERING, SCIENCE, LAW, EDM, MANAGEMENT, HEALTH_SCIENCES];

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
