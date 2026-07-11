"use client";

import { useEffect, useState } from "react";
import { gradeFromScore, MAX_SCORE } from "@/lib/grading";

interface Row {
  enrolmentId: string;
  matricNo: string;
  caScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  grade: string | null;
  status: "draft" | "validated" | "published" | null;
}

export default function Gradebook({
  courseId,
  session,
  semester,
}: {
  courseId: string;
  session: string;
  semester: "first" | "second";
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [edits, setEdits] = useState<Record<string, { ca: string; exam: string }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ session, semester }).toString();
    fetch(`/api/staff/courses/${courseId}/gradebook?${qs}`)
      .then((r) => r.json())
      .then((data) => setRows(data.rows ?? []))
      .finally(() => setLoading(false));
  }, [courseId, session, semester]);

  function edited(row: Row): { ca: string; exam: string } {
    return (
      edits[row.enrolmentId] ?? {
        ca: row.caScore?.toString() ?? "",
        exam: row.examScore?.toString() ?? "",
      }
    );
  }

  function setEdit(row: Row, field: "ca" | "exam", value: string) {
    setEdits((prev) => ({
      ...prev,
      [row.enrolmentId]: { ...edited(row), ...prev[row.enrolmentId], [field]: value },
    }));
  }

  function liveTotalGrade(ca: string, exam: string): { total: number | null; grade: string | null } {
    const caN = ca === "" ? null : Number(ca);
    const examN = exam === "" ? null : Number(exam);
    if (caN === null || examN === null || Number.isNaN(caN) || Number.isNaN(examN)) {
      return { total: null, grade: null };
    }
    const total = caN + examN;
    if (total < 0 || total > MAX_SCORE) return { total, grade: null };
    return { total, grade: gradeFromScore(total) };
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const payload = Object.entries(edits).map(([enrolmentId, v]) => ({
        enrolmentId,
        caScore: v.ca === "" ? null : Number(v.ca),
        examScore: v.exam === "" ? null : Number(v.exam),
      }));
      const res = await fetch(`/api/staff/courses/${courseId}/gradebook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, semester, rows: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setMessage(
        `Saved ${data.saved} row(s)${data.audited ? `, ${data.audited} logged as corrections` : ""}.` +
          (data.errors?.length ? ` ${data.errors.length} row(s) had errors.` : ""),
      );
      setEdits({});
      const qs = new URLSearchParams({ session, semester }).toString();
      const fresh = await fetch(`/api/staff/courses/${courseId}/gradebook?${qs}`).then((r) =>
        r.json(),
      );
      setRows(fresh.rows ?? []);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-black/40 dark:text-white/40">Loading…</p>;
  if (rows.length === 0) {
    return (
      <p className="text-sm text-black/40 dark:text-white/40">
        No students enrolled for this offering.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {message && <p className="text-sm">{message}</p>}
      <div className="max-h-96 overflow-auto rounded-md border border-black/10 dark:border-white/10">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-black/5 text-left dark:bg-zinc-900">
            <tr>
              <th className="px-2 py-1.5">Matric</th>
              <th className="px-2 py-1.5">CA</th>
              <th className="px-2 py-1.5">Exam</th>
              <th className="px-2 py-1.5">Total</th>
              <th className="px-2 py-1.5">Grade</th>
              <th className="px-2 py-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const e = edited(row);
              const { total, grade } = liveTotalGrade(e.ca, e.exam);
              return (
                <tr key={row.enrolmentId} className="border-t border-black/5 dark:border-white/10">
                  <td className="px-2 py-1.5">{row.matricNo}</td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      max={MAX_SCORE}
                      value={e.ca}
                      onChange={(ev) => setEdit(row, "ca", ev.target.value)}
                      className="w-16 rounded border border-black/15 bg-transparent px-1.5 py-0.5 dark:border-white/20"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      max={MAX_SCORE}
                      value={e.exam}
                      onChange={(ev) => setEdit(row, "exam", ev.target.value)}
                      className="w-16 rounded border border-black/15 bg-transparent px-1.5 py-0.5 dark:border-white/20"
                    />
                  </td>
                  <td className="px-2 py-1.5">{total ?? "—"}</td>
                  <td className="px-2 py-1.5 font-medium">{grade ?? "—"}</td>
                  <td className="px-2 py-1.5 capitalize">{row.status ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        onClick={save}
        disabled={saving || Object.keys(edits).length === 0}
        className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
