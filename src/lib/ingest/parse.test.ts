import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { parseCsv, parseWorkbook, parseUpload, extensionOf } from "./parse";

describe("extensionOf", () => {
  it("recognizes supported types", () => {
    expect(extensionOf("results.csv")).toBe("csv");
    expect(extensionOf("RESULTS.XLSX")).toBe("xlsx");
    expect(extensionOf("old.xls")).toBe("xls");
    expect(extensionOf("notes.txt")).toBeNull();
    expect(extensionOf("noext")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("parses headers and rows, skipping blank lines", () => {
    const csv = "Matric No,CA,Exam\nMAT001,25,60\n\nMAT002,20,50\n";
    const out = parseCsv(csv);
    expect(out.headers).toEqual(["Matric No", "CA", "Exam"]);
    expect(out.rowCount).toBe(2);
    expect(out.rows[0]).toEqual({ "Matric No": "MAT001", CA: "25", Exam: "60" });
    expect(out.rows[1]["Matric No"]).toBe("MAT002");
  });

  it("names blank headers and drops prototype-polluting keys", () => {
    const csv = "__proto__,,Score\nx,y,90\n";
    const out = parseCsv(csv);
    expect(out.headers).toEqual(["__proto__", "column_2", "Score"]);
    // __proto__ must not appear as an own key and must not pollute the proto.
    expect(Object.prototype.hasOwnProperty.call(out.rows[0], "__proto__")).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(out.rows[0]["Score"]).toBe("90");
  });
});

describe("parseWorkbook (xlsx round-trip)", () => {
  function buildXlsx(matrix: (string | number)[][]): Buffer {
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  }

  it("parses the first worksheet into headers + rows", () => {
    const buf = buildXlsx([
      ["Reg Number", "Continuous Assessment", "Examination"],
      ["MAT001", 30, 55],
      ["MAT002", 28, 61],
    ]);
    const out = parseWorkbook(buf);
    expect(out.headers).toEqual([
      "Reg Number",
      "Continuous Assessment",
      "Examination",
    ]);
    expect(out.rowCount).toBe(2);
    expect(out.rows[1]).toEqual({
      "Reg Number": "MAT002",
      "Continuous Assessment": "28",
      Examination: "61",
    });
  });

  it("parseUpload routes by extension", () => {
    const buf = buildXlsx([["Matric"], ["MAT001"]]);
    expect(parseUpload("f.xlsx", buf).headers).toEqual(["Matric"]);
    expect(parseUpload("f.csv", Buffer.from("Matric\nMAT001\n")).headers).toEqual([
      "Matric",
    ]);
    expect(() => parseUpload("f.txt", buf)).toThrow(/unsupported/);
  });
});
