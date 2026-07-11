"use client";

import { useState } from "react";
import type { CanonicalField } from "@/lib/ingest/headerMatch";

const FIELD_LABELS: Record<CanonicalField, string> = {
  matric_no: "Matric No.",
  ca_score: "CA score",
  exam_score: "Exam score",
  total_score: "Total score",
};
const FIELDS: CanonicalField[] = ["matric_no", "ca_score", "exam_score", "total_score"];

interface CreateResponse {
  uploadId: string;
  headers: string[];
  sampleRows: Record<string, string>[];
  suggested: {
    mapping: Record<CanonicalField, string | null>;
    unresolved: CanonicalField[];
  };
}

interface ReviewRow {
  rowIndex: number;
  raw: Record<string, string>;
  validated: {
    matricNo: string;
    caScore: number | null;
    examScore: number | null;
    totalScore: number | null;
    grade: string | null;
    errors: string[];
  };
  status: "matched" | "ambiguous" | "unmatched";
  studentName: string | null;
  duplicateInFile: boolean;
  alreadyHasScore: boolean;
  committable: boolean;
}

interface ReviewResponse {
  rows: ReviewRow[];
  summary: {
    total: number;
    committable: number;
    matched: number;
    ambiguous: number;
    unmatched: number;
    withErrors: number;
    alreadyScored: number;
  };
}

type Stage =
  | { name: "idle" }
  | { name: "mapping"; upload: CreateResponse; mapping: Record<CanonicalField, string | null> }
  | { name: "review"; uploadId: string; review: ReviewResponse }
  | { name: "done"; result: { inserted: number; updated: number; skipped: number; audited: number } };

export default function UploadWizard({
  courseId,
  session,
  semester,
}: {
  courseId: string;
  session: string;
  semester: "first" | "second";
}) {
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("file") as HTMLInputElement;
    const file = fileInput.files?.[0];
    if (!file) return;

    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("courseId", courseId);
      fd.append("session", session);
      fd.append("semester", semester);
      const res = await fetch("/api/staff/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setStage({ name: "mapping", upload: data, mapping: data.suggested.mapping });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function askAi() {
    if (stage.name !== "mapping") return;
    const unresolved = FIELDS.filter((f) => !stage.mapping[f]);
    if (unresolved.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/staff/uploads/${stage.upload.uploadId}/mapping`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unresolved, sampleRows: stage.upload.sampleRows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "AI suggestion failed");
      setStage({
        name: "mapping",
        upload: stage.upload,
        mapping: { ...stage.mapping, ...data.suggestion },
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function setField(field: CanonicalField, header: string) {
    if (stage.name !== "mapping") return;
    setStage({
      ...stage,
      mapping: { ...stage.mapping, [field]: header === "" ? null : header },
    });
  }

  async function confirmMapping() {
    if (stage.name !== "mapping") return;
    if (!stage.mapping.matric_no) {
      setError("Matric No. must be mapped before continuing");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const uploadId = stage.upload.uploadId;
      const patchRes = await fetch(`/api/staff/uploads/${uploadId}/mapping`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mapping: stage.mapping }),
      });
      if (!patchRes.ok) throw new Error((await patchRes.json()).error);

      const reviewRes = await fetch(`/api/staff/uploads/${uploadId}/review`);
      const review = await reviewRes.json();
      if (!reviewRes.ok) throw new Error(review.error ?? "Review failed");
      setStage({ name: "review", uploadId, review });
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
      const res = await fetch(`/api/staff/uploads/${stage.uploadId}/commit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Commit failed");
      setStage({ name: "done", result: data });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-black/10 p-4 dark:border-white/10">
      <h3 className="font-semibold">Upload spreadsheet</h3>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {stage.name === "idle" && (
        <form onSubmit={handleUpload} className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            name="file"
            accept=".csv,.xlsx,.xls"
            required
            className="text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? "Uploading…" : "Upload"}
          </button>
        </form>
      )}

      {stage.name === "mapping" && (
        <div className="space-y-3">
          <p className="text-sm text-black/60 dark:text-white/60">
            Confirm which column in your file maps to each field. Fields the
            system couldn&apos;t confidently resolve are left blank —
            you can pick manually or ask AI to suggest one.
          </p>
          <div className="space-y-2">
            {FIELDS.map((field) => (
              <div key={field} className="flex items-center gap-3">
                <label className="w-32 text-sm font-medium">{FIELD_LABELS[field]}</label>
                <select
                  value={stage.mapping[field] ?? ""}
                  onChange={(e) => setField(field, e.target.value)}
                  className="flex-1 rounded-md border border-black/15 bg-transparent px-2 py-1 text-sm dark:border-white/20"
                >
                  <option value="">— not mapped —</option>
                  {stage.upload.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={askAi}
              disabled={busy}
              className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 disabled:opacity-50 dark:border-white/20 dark:hover:bg-white/10"
            >
              Ask AI to suggest unmapped fields
            </button>
            <button
              onClick={confirmMapping}
              disabled={busy}
              className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy ? "Validating…" : "Confirm mapping & review"}
            </button>
          </div>
        </div>
      )}

      {stage.name === "review" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3 text-xs">
            <Badge label={`${stage.review.summary.total} rows`} />
            <Badge label={`${stage.review.summary.committable} committable`} tone="good" />
            <Badge label={`${stage.review.summary.ambiguous} ambiguous`} tone="warn" />
            <Badge label={`${stage.review.summary.unmatched} unmatched`} tone="warn" />
            <Badge label={`${stage.review.summary.withErrors} with errors`} tone="bad" />
            <Badge label={`${stage.review.summary.alreadyScored} re-upload/correction`} tone="warn" />
          </div>
          <div className="max-h-96 overflow-auto rounded-md border border-black/10 dark:border-white/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-black/5 text-left dark:bg-zinc-900">
                <tr>
                  <th className="px-2 py-1.5">Matric</th>
                  <th className="px-2 py-1.5">Student</th>
                  <th className="px-2 py-1.5">CA</th>
                  <th className="px-2 py-1.5">Exam</th>
                  <th className="px-2 py-1.5">Total</th>
                  <th className="px-2 py-1.5">Grade</th>
                  <th className="px-2 py-1.5">Status</th>
                  <th className="px-2 py-1.5">Flags</th>
                </tr>
              </thead>
              <tbody>
                {stage.review.rows.map((r) => (
                  <tr
                    key={r.rowIndex}
                    className={
                      "border-t border-black/5 dark:border-white/10 " +
                      (!r.committable ? "bg-red-50 dark:bg-red-950/30" : "")
                    }
                  >
                    <td className="px-2 py-1.5">{r.validated.matricNo}</td>
                    <td className="px-2 py-1.5">{r.studentName ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.validated.caScore ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.validated.examScore ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.validated.totalScore ?? "—"}</td>
                    <td className="px-2 py-1.5">{r.validated.grade ?? "—"}</td>
                    <td className="px-2 py-1.5 capitalize">{r.status}</td>
                    <td className="px-2 py-1.5">
                      {[
                        ...r.validated.errors,
                        r.duplicateInFile ? "duplicate in file" : null,
                        r.alreadyHasScore ? "existing score (correction)" : null,
                      ]
                        .filter(Boolean)
                        .join("; ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={commit}
            disabled={busy || stage.review.summary.committable === 0}
            className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy
              ? "Committing…"
              : `Commit ${stage.review.summary.committable} row(s) to scores`}
          </button>
        </div>
      )}

      {stage.name === "done" && (
        <div className="space-y-3">
          <p className="text-sm">
            Committed: {stage.result.inserted} new, {stage.result.updated} updated,{" "}
            {stage.result.skipped} skipped, {stage.result.audited} logged as
            corrections.
          </p>
          <button
            onClick={() => setStage({ name: "idle" })}
            className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
          >
            Upload another file
          </button>
        </div>
      )}
    </div>
  );
}

function Badge({ label, tone }: { label: string; tone?: "good" | "warn" | "bad" }) {
  const cls =
    tone === "good"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
      : tone === "warn"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
        : tone === "bad"
          ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
          : "bg-black/5 dark:bg-white/10";
  return <span className={`rounded-full px-2 py-1 font-medium ${cls}`}>{label}</span>;
}
