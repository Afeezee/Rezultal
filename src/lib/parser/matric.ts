import { allMatricCodes, type CollegeConfig } from "./config";

/**
 * Matric numbers look like `U/24/CS/0022` — PREFIX / 2-digit year /
 * department code / serial. Real files vary the serial length (203 vs 0643),
 * so 3–5 digits are all valid. The department code must belong to the
 * college's configured matric codes.
 */
const CANONICAL = /^[A-Z]{1,2}\/\d{2}\/([A-Z]{2})\/\d{3,5}$/;

export function normalizeMatric(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidMatric(matric: string, config: CollegeConfig): boolean {
  const m = normalizeMatric(matric).match(CANONICAL);
  if (!m) return false;
  return allMatricCodes(config).includes(m[1]);
}

export interface MatricCorrection {
  from: string;
  to: string;
  reason: string;
}

/**
 * For a matric that fails validation, propose the single most likely
 * correction — ONLY when the fix is unambiguous (per the reference parser):
 *   - doubled slashes collapsed:      U//25/BC/1372 → U/25/BC/1372
 *   - letter O for zero in digits:    U/25/CS/O314  → U/25/CS/0314
 *   - digit 1 for letter I in the department code: U/22/1C/0014 → U/22/IC/0014
 * The suggestion is returned for a HUMAN to confirm — never auto-applied.
 * Returns null when no unambiguous correction produces a valid matric.
 */
export function suggestMatricCorrection(
  raw: string,
  config: CollegeConfig,
): MatricCorrection | null {
  const original = normalizeMatric(raw);
  if (isValidMatric(original, config)) return null;

  const reasons: string[] = [];
  let candidate = original;

  // 1. Collapse doubled slashes.
  if (/\/\//.test(candidate)) {
    candidate = candidate.replace(/\/+/g, "/");
    reasons.push("doubled slash removed");
  }

  const parts = candidate.split("/");
  if (parts.length !== 4) return null;
  const prefix = parts[0];
  let [, year, dept, serial] = parts;

  // 2. Digit-for-letter confusions in the letter segments.
  const deptFixed = dept.replace(/1/g, "I").replace(/0/g, "O");
  if (deptFixed !== dept) {
    reasons.push(`department code "${dept}" read as "${deptFixed}"`);
    dept = deptFixed;
  }

  // 3. Letter-for-digit confusions in the numeric segments.
  const digitFix = (s: string) => s.replace(/O/g, "0").replace(/[IL]/g, "1");
  const yearFixed = digitFix(year);
  if (yearFixed !== year) {
    reasons.push(`year "${year}" read as "${yearFixed}"`);
    year = yearFixed;
  }
  const serialFixed = digitFix(serial);
  if (serialFixed !== serial) {
    reasons.push(`serial "${serial}" read as "${serialFixed}"`);
    serial = serialFixed;
  }

  const fixed = [prefix, year, dept, serial].join("/");
  if (fixed === original || !isValidMatric(fixed, config)) return null;

  return { from: raw.trim(), to: fixed, reason: reasons.join("; ") };
}
