"use client";

import { useEffect, useState } from "react";

interface Entry {
  studentId: string;
  matricNo: string;
  name: string;
  assessment: { atRisk: boolean; reasons: string[] };
}

export default function AtRiskList({
  departmentId,
  session,
  semester,
}: {
  departmentId: string;
  session: string;
  semester: "first" | "second";
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ departmentId, session, semester }).toString();
    fetch(`/api/admin/at-risk?${qs}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Failed to load");
        setEntries(data.flagged);
      })
      .catch((e) => setError(e.message));
  }, [departmentId, session, semester]);

  if (error) return <p className="text-sm text-red-600 dark:text-red-400">{error}</p>;
  if (entries === null) return <p className="text-sm text-black/40 dark:text-white/40">Loading…</p>;
  if (entries.length === 0) return <p className="text-sm text-black/40 dark:text-white/40">No students flagged.</p>;

  return (
    <ul className="space-y-2">
      {entries.map((e) => (
        <li key={e.studentId} className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/30">
          <p className="font-medium">{e.name} <span className="font-mono text-xs text-black/50 dark:text-white/50">{e.matricNo}</span></p>
          <ul className="mt-1 list-inside list-disc text-black/70 dark:text-white/70">
            {e.assessment.reasons.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </li>
      ))}
    </ul>
  );
}
