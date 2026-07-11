"use client";

import { useState } from "react";

export default function PublishButton({
  courseId,
  session,
  semester,
}: {
  courseId: string;
  session: string;
  semester: "first" | "second";
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function publish() {
    if (!confirm("Publish validated scores for this offering? Students will be notified.")) {
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/staff/courses/${courseId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, semester }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publish failed");
      setResult(
        `Published ${data.published} score(s) for ${data.studentsRecomputed} student(s); ${data.notified} notified.`,
      );
    } catch (e) {
      setResult((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={publish}
        disabled={busy}
        className="rounded-md bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {busy ? "Publishing…" : "Publish results"}
      </button>
      {result && <p className="text-sm text-black/60 dark:text-white/60">{result}</p>}
    </div>
  );
}
