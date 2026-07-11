import * as XLSX from "xlsx";
import Papa from "papaparse";

/**
 * Server-side spreadsheet parsing for the score-ingestion pipeline.
 *
 * SECURITY: parsing runs ONLY on the server (never trust client-side parsing
 * for committed data). We additionally:
 *   - cap file size and row count (DoS / ReDoS guard),
 *   - read only the first worksheet,
 *   - coerce every cell to a trimmed string and drop dangerous keys
 *     (__proto__ etc.) so a crafted header can't pollute Object.prototype.
 *
 * NOTE: xlsx@0.18.5 (npm) is the last npm release and has known advisories.
 * Before production, upgrade to the patched SheetJS CDN build. The mitigations
 * above reduce, but do not fully eliminate, that exposure.
 */

export interface ParsedSheet {
  /** Header row, in file order, original text (trimmed). */
  headers: string[];
  /** Data rows keyed by header. All values are trimmed strings. */
  rows: Record<string, string>[];
  rowCount: number;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ROWS = 2000;

const DANGEROUS_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export type SupportedExt = "csv" | "xlsx" | "xls";

export function extensionOf(fileName: string): SupportedExt | null {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = m?.[1];
  if (ext === "csv" || ext === "xlsx" || ext === "xls") return ext;
  return null;
}

function cellToString(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

/** Build ParsedSheet from an array-of-arrays (row 0 = headers). */
function fromMatrix(matrix: unknown[][]): ParsedSheet {
  if (matrix.length === 0) {
    return { headers: [], rows: [], rowCount: 0 };
  }

  const rawHeaders = matrix[0].map(cellToString);
  // Preserve original header text for display; de-duplicate blanks so keys are
  // stable. Blank headers become "column_N".
  const headers = rawHeaders.map((h, i) => (h === "" ? `column_${i + 1}` : h));

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_ROWS) {
    throw new Error(
      `file has ${dataRows.length} data rows, exceeding the ${MAX_ROWS}-row limit`,
    );
  }

  const rows: Record<string, string>[] = [];
  for (const raw of dataRows) {
    // Skip fully-empty rows.
    if (!raw.some((c) => cellToString(c) !== "")) continue;

    const row: Record<string, string> = Object.create(null);
    headers.forEach((h, i) => {
      if (DANGEROUS_KEYS.has(h)) return; // prototype-pollution guard
      row[h] = cellToString(raw[i]);
    });
    // Convert the null-proto object to a plain one for downstream JSON.
    rows.push({ ...row });
  }

  return { headers, rows, rowCount: rows.length };
}

/** Parse a CSV buffer with PapaParse. */
export function parseCsv(data: Buffer | string): ParsedSheet {
  const text = typeof data === "string" ? data : data.toString("utf8");
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: "greedy",
  });
  // Ignore benign warnings: single-column files can't auto-detect a delimiter,
  // and ragged rows are handled by fromMatrix (missing cells → "").
  const fatal = result.errors.filter(
    (e) => e.code !== "UndetectableDelimiter" && e.type !== "FieldMismatch",
  );
  if (fatal.length > 0) {
    throw new Error(`CSV parse error at row ${fatal[0].row}: ${fatal[0].message}`);
  }
  return fromMatrix(result.data as unknown[][]);
}

/** Parse an .xlsx/.xls buffer with SheetJS (first worksheet only). */
export function parseWorkbook(data: Buffer): ParsedSheet {
  const wb = XLSX.read(data, { type: "buffer", cellDates: true });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return { headers: [], rows: [], rowCount: 0 };
  const sheet = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  return fromMatrix(matrix as unknown[][]);
}

/** Parse an uploaded file by extension. Enforces the size cap. */
export function parseUpload(fileName: string, data: Buffer): ParsedSheet {
  if (data.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error(
      `file is ${data.byteLength} bytes, exceeding the ${MAX_UPLOAD_BYTES}-byte limit`,
    );
  }
  const ext = extensionOf(fileName);
  if (!ext) {
    throw new Error(
      `unsupported file type: ${fileName} (expected .csv, .xlsx, or .xls)`,
    );
  }
  return ext === "csv" ? parseCsv(data) : parseWorkbook(data);
}
