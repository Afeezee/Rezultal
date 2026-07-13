"use client";

import { useState } from "react";

interface SheetSummary {
  sheetName: string;
  departmentCode: string | null;
  level: number | null;
  totalRows: number;
  okRows: number;
  flaggedRows: number;
  issues: string[];
}
interface FlaggedRow {
  sheetName: string;
  rowIndex: number;
  raw: Record<string, unknown>;
  issues: string[];
  suggestedCorrection: { from: string; to: string; reason: string } | null;
}
interface CommitResult {
  studentsCreated: number;
  studentsUpdated: number;
  cohortsCreated: number;
  enrolmentsCreated: number;
  rowsSkipped: number;
}
type Stage =
  | { name: "idle" }
  | { name: "review"; uploadId: string; summaries: SheetSummary[]; flagged: FlaggedRow[] }
  | { name: "done"; result: CommitResult };

export function WorkbookImport({
  colleges,
}: {
  colleges: { id: string; code: string; name: string }[];
}) {
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      const flaggedRes = await fetch(`/api/admin/import/${data.uploadId}/flagged`);
      const flaggedData = await flaggedRes.json();
      setStage({
        name: "review",
        uploadId: data.uploadId,
        summaries: data.summaries,
        flagged: flaggedData.rows ?? [],
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (stage.name !== "review") return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/import/${stage.uploadId}/commit`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Commit failed");
      setStage({ name: "done", result: data });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

  return (
    <div className="space-y-4 rounded-lg border border-black/10 p-4 dark:border-white/10">
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {stage.name === "idle" && (
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col text-xs">
            College
            <select name="collegeId" required className={`${input} mt-0.5`}>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-xs">
            Session
            <input name="session" placeholder="2024/2025" required pattern="\d{4}/\d{4}" className={`${input} mt-0.5 w-28`} />
          </label>
          <label className="flex flex-col text-xs">
            Semester
            <select name="semester" required className={`${input} mt-0.5`}>
              <option value="first">First</option>
              <option value="second">Second</option>
            </select>
          </label>
          <input type="file" name="file" accept=".xlsx,.xls" required className="text-sm" />
          <button disabled={busy} className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50">
            {busy ? "Parsing…" : "Upload workbook"}
          </button>
        </form>
      )}

      {stage.name === "review" && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-md border border-black/10 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/5">
                <tr>
                  <th className="px-3 py-2">Sheet</th>
                  <th className="px-3 py-2">Dept</th>
                  <th className="px-3 py-2">Level</th>
                  <th className="px-3 py-2">Rows</th>
                  <th className="px-3 py-2">OK</th>
                  <th className="px-3 py-2">Flagged</th>
                </tr>
              </thead>
              <tbody>
                {stage.summaries.map((s) => (
                  <tr key={s.sheetName} className="border-t border-black/5 dark:border-white/10">
                    <td className="px-3 py-1.5 font-medium">{s.sheetName}</td>
                    <td className="px-3 py-1.5">{s.departmentCode ?? <span className="text-red-500">?</span>}</td>
                    <td className="px-3 py-1.5">{s.level ?? "—"}</td>
                    <td className="px-3 py-1.5">{s.totalRows}</td>
                    <td className="px-3 py-1.5 text-emerald-600 dark:text-emerald-400">{s.okRows}</td>
                    <td className={`px-3 py-1.5 ${s.flaggedRows ? "text-amber-600 dark:text-amber-400" : ""}`}>{s.flaggedRows}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {stage.flagged.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium">Flagged rows ({stage.flagged.length}) — will be skipped on commit:</p>
              <div className="max-h-72 overflow-auto rounded-md border border-amber-300 dark:border-amber-800">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-amber-50 text-left dark:bg-amber-950/40">
                    <tr>
                      <th className="px-2 py-1.5">Sheet · Row</th>
                      <th className="px-2 py-1.5">Matric</th>
                      <th className="px-2 py-1.5">Issues</th>
                      <th className="px-2 py-1.5">Suggested fix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stage.flagged.map((r, i) => (
                      <tr key={i} className="border-t border-amber-200 dark:border-amber-900">
                        <td className="px-2 py-1.5 whitespace-nowrap">{r.sheetName} · {r.rowIndex}</td>
                        <td className="px-2 py-1.5 font-mono">{String(r.raw.matricNo ?? "—")}</td>
                        <td className="px-2 py-1.5">{r.issues.join("; ")}</td>
                        <td className="px-2 py-1.5">
                          {r.suggestedCorrection ? (
                            <span className="font-mono">{r.suggestedCorrection.to}</span>
                          ) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button onClick={commit} disabled={busy} className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50">
              {busy ? "Committing…" : "Commit (create students, cohorts, enrolments)"}
            </button>
            <button onClick={() => setStage({ name: "idle" })} className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10">
              Cancel
            </button>
          </div>
        </div>
      )}

      {stage.name === "done" && (
        <div className="space-y-3">
          <p className="text-sm">
            Imported: <strong>{stage.result.studentsCreated}</strong> new students,{" "}
            {stage.result.studentsUpdated} updated, {stage.result.cohortsCreated} cohorts,{" "}
            {stage.result.enrolmentsCreated} enrolments{stage.result.rowsSkipped ? `, ${stage.result.rowsSkipped} rows skipped` : ""}.
          </p>
          <button onClick={() => setStage({ name: "idle" })} className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10">
            Import another workbook
          </button>
        </div>
      )}
    </div>
  );
}
