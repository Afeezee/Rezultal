"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface PreviewRow {
  rowIndex: number;
  sheetName: string;
  matricNo: string;
  studentName: string | null;
  att: number | null;
  ca: number | null;
  exam: number | null;
  computedTotal: number | null;
  computedGrade: string | null;
  sheetGrade: string | null;
  mismatch: boolean;
  status: "matched" | "unmatched" | "flagged" | "new";
  issues: string[];
  committable: boolean;
  alreadyScored: boolean;
  willCreateStudent: boolean;
}
interface Preview {
  uploadId: string;
  rows: PreviewRow[];
  summary: {
    total: number; committable: number; unmatched: number;
    flagged: number; mismatches: number; alreadyScored: number; newStudents: number;
  };
}
interface CommitResult { inserted: number; updated: number; audited: number; skipped: number; autoEnrolled: number }

type Stage =
  | { name: "idle" }
  | { name: "review"; preview: Preview }
  | { name: "done"; result: CommitResult };

export function ScoreReturn({
  courseId,
  session,
  semester,
}: {
  courseId: string;
  session: string;
  semester: "first" | "second";
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("session", session);
    fd.set("semester", semester);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/staff/courses/${courseId}/return`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setStage({ name: "review", preview: data });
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
      const res = await fetch(`/api/staff/courses/${courseId}/return`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId: stage.preview.uploadId, session, semester }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Commit failed");
      setStage({ name: "done", result: data });
      router.refresh();
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          window.location.reload();
        }, 700);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface space-y-4">
      <h3 className="font-semibold">Return scores (upload filled sheet)</h3>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {stage.name === "idle" && (
        <form onSubmit={upload} className="flex flex-wrap items-center gap-3">
          <input type="file" name="file" accept=".xlsx,.xls" required className="text-sm" />
          <button disabled={busy} className="btn-primary">
            {busy ? "Parsing…" : "Upload & review"}
          </button>
          <p className="w-full text-xs text-black/50 dark:text-white/50">
            Total &amp; grade are always recomputed by the system — the sheet&apos;s own values are shown only to flag mismatches. If this offering has no roster yet, clean rows in the uploaded template will create the students/enrolments needed for result processing.
          </p>
        </form>
      )}

      {stage.name === "review" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge label={`${stage.preview.summary.total} rows`} />
            <Badge label={`${stage.preview.summary.committable} committable`} tone="good" />
            {stage.preview.summary.newStudents > 0 && (
              <Badge label={`${stage.preview.summary.newStudents} new student(s) — will be created`} tone="good" />
            )}
            <Badge label={`${stage.preview.summary.unmatched} unmatched`} tone="warn" />
            <Badge label={`${stage.preview.summary.flagged} flagged`} tone="bad" />
            <Badge label={`${stage.preview.summary.mismatches} sheet≠computed`} tone="warn" />
            <Badge label={`${stage.preview.summary.alreadyScored} re-score`} tone="warn" />
          </div>
          {stage.preview.summary.newStudents > 0 && (
            <p className="text-xs text-black/50 dark:text-white/50">
              Rows marked <span className="font-medium text-emerald-700 dark:text-emerald-400">new</span> have no prior record —
              committing will create the student and enrol them in this course from this sheet, no separate import required.
            </p>
          )}
          <div className="max-h-96 overflow-auto rounded-md border border-black/10 dark:border-white/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-black/5 text-left dark:bg-zinc-900">
                <tr>
                  <th className="px-2 py-1.5">Matric</th><th className="px-2 py-1.5">Student</th>
                  <th className="px-2 py-1.5">ATT</th><th className="px-2 py-1.5">CA</th><th className="px-2 py-1.5">EXAM</th>
                  <th className="px-2 py-1.5">Total</th><th className="px-2 py-1.5">Grade</th>
                  <th className="px-2 py-1.5">Sheet</th><th className="px-2 py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {stage.preview.rows.map((r) => (
                  <tr key={`${r.sheetName}-${r.rowIndex}`} className={"border-t border-black/5 dark:border-white/10 " + (!r.committable ? "bg-red-50 dark:bg-red-950/30" : r.willCreateStudent ? "bg-emerald-50 dark:bg-emerald-950/20" : r.mismatch ? "bg-amber-50 dark:bg-amber-950/30" : "")}>
                    <td className="px-2 py-1.5 font-mono">{r.matricNo}</td>
                    <td className="px-2 py-1.5">{r.studentName ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.att ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.ca ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.exam ?? "—"}</td>
                    <td className="px-2 py-1.5 font-medium">{r.computedTotal ?? "—"}</td>
                    <td className="px-2 py-1.5 font-medium">{r.computedGrade ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.mismatch ? <span className="text-amber-600 dark:text-amber-400">said {r.sheetGrade}</span> : "✓"}</td>
                    <td className="px-2 py-1.5">
                      {r.willCreateStudent ? <span className="font-medium text-emerald-700 dark:text-emerald-400">new</span> : r.issues.length ? r.issues.join("; ") : r.status}
                      {r.alreadyScored ? " · re-score" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button onClick={commit} disabled={busy || stage.preview.summary.committable === 0} className="btn-primary">
              {busy ? "Committing…" : `Commit ${stage.preview.summary.committable} score(s)`}
            </button>
            <button onClick={() => setStage({ name: "idle" })} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      {stage.name === "done" && (
        <div className="space-y-3">
          <p className="text-sm">
            {stage.result.inserted} new, {stage.result.updated} updated
            {stage.result.autoEnrolled ? `, ${stage.result.autoEnrolled} student(s) newly enrolled` : ""}
            {stage.result.audited ? `, ${stage.result.audited} logged as corrections` : ""}
            {stage.result.skipped ? `, ${stage.result.skipped} skipped` : ""}. Refreshing workspace…
          </p>
          <button onClick={() => setStage({ name: "idle" })} className="btn-secondary">Upload another</button>
        </div>
      )}
    </div>
  );
}

function Badge({ label, tone }: { label: string; tone?: "good" | "warn" | "bad" }) {
  const cls =
    tone === "good" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
      : tone === "warn" ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
      : tone === "bad" ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
      : "bg-black/5 dark:bg-white/10";
  return <span className={`rounded-full px-2 py-1 font-medium ${cls}`}>{label}</span>;
}
