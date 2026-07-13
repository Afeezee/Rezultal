"use client";

import { useEffect, useState } from "react";
import { computeScore, ATT_MAX, CA_MAX, EXAM_MAX } from "@/lib/grading";

interface Row {
  enrolmentId: string;
  matricNo: string;
  name: string;
  att: number | null;
  ca: number | null;
  exam: number | null;
  total: number | null;
  grade: string | null;
  status: "draft" | "validated" | "published" | null;
}
type Edit = { att: string; ca: string; exam: string };

export function Gradebook({
  courseId,
  session,
  semester,
}: {
  courseId: string;
  session: string;
  semester: "first" | "second";
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const qs = new URLSearchParams({ session, semester }).toString();

  async function reload() {
    const data = await fetch(`/api/staff/courses/${courseId}/gradebook?${qs}`).then((r) => r.json());
    setRows(data.rows ?? []);
  }
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await fetch(`/api/staff/courses/${courseId}/gradebook?${qs}`).then((r) => r.json());
      if (cancelled) return;
      setRows(data.rows ?? []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [courseId, qs]);

  function editOf(r: Row): Edit {
    return edits[r.enrolmentId] ?? {
      att: r.att?.toString() ?? "",
      ca: r.ca?.toString() ?? "",
      exam: r.exam?.toString() ?? "",
    };
  }
  function setField(r: Row, field: keyof Edit, value: string) {
    setEdits((p) => ({ ...p, [r.enrolmentId]: { ...editOf(r), ...p[r.enrolmentId], [field]: value } }));
  }
  function live(e: Edit): { total: number | null; grade: string | null } {
    const a = e.att === "" ? null : Number(e.att);
    const c = e.ca === "" ? null : Number(e.ca);
    const x = e.exam === "" ? null : Number(e.exam);
    if (a == null || c == null || x == null) return { total: null, grade: null };
    try {
      return computeScore({ att: a, ca: c, exam: x });
    } catch {
      return { total: null, grade: null };
    }
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const payload = Object.entries(edits).map(([enrolmentId, e]) => ({
        enrolmentId,
        att: e.att === "" ? null : Number(e.att),
        ca: e.ca === "" ? null : Number(e.ca),
        exam: e.exam === "" ? null : Number(e.exam),
      }));
      const res = await fetch(`/api/staff/courses/${courseId}/gradebook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, semester, rows: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setMessage(`Saved ${data.saved}${data.audited ? `, ${data.audited} corrections logged` : ""}${data.errors?.length ? `, ${data.errors.length} errors` : ""}.`);
      setEdits({});
      await reload();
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
        No students are enrolled for this offering yet. Upload the filled
        course template above first — committing clean rows can create the
        students/enrolments for this course automatically.
      </p>
    );
  }

  const numCls = "w-14 rounded border border-black/15 bg-transparent px-1.5 py-0.5 dark:border-white/20";

  return (
    <div className="space-y-3">
      {message && <p className="text-sm">{message}</p>}
      <div className="max-h-96 overflow-auto rounded-md border border-black/10 dark:border-white/10">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-black/5 text-left dark:bg-zinc-900">
            <tr>
              <th className="px-2 py-1.5">Matric</th><th className="px-2 py-1.5">Name</th>
              <th className="px-2 py-1.5">ATT/{ATT_MAX}</th><th className="px-2 py-1.5">CA/{CA_MAX}</th><th className="px-2 py-1.5">EXAM/{EXAM_MAX}</th>
              <th className="px-2 py-1.5">Total</th><th className="px-2 py-1.5">Grade</th><th className="px-2 py-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const e = editOf(row);
              const { total, grade } = live(e);
              return (
                <tr key={row.enrolmentId} className="border-t border-black/5 dark:border-white/10">
                  <td className="px-2 py-1.5 font-mono text-xs">{row.matricNo}</td>
                  <td className="px-2 py-1.5">{row.name}</td>
                  <td className="px-2 py-1.5"><input type="number" min={0} max={ATT_MAX} value={e.att} onChange={(ev) => setField(row, "att", ev.target.value)} className={numCls} /></td>
                  <td className="px-2 py-1.5"><input type="number" min={0} max={CA_MAX} value={e.ca} onChange={(ev) => setField(row, "ca", ev.target.value)} className={numCls} /></td>
                  <td className="px-2 py-1.5"><input type="number" min={0} max={EXAM_MAX} value={e.exam} onChange={(ev) => setField(row, "exam", ev.target.value)} className={numCls} /></td>
                  <td className="px-2 py-1.5">{total ?? "—"}</td>
                  <td className="px-2 py-1.5 font-medium">{grade ?? "—"}</td>
                  <td className="px-2 py-1.5 capitalize">{row.status ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button onClick={save} disabled={saving || Object.keys(edits).length === 0} className="btn-primary">
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
