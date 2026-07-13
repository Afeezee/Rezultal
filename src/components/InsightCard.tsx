"use client";

import { useEffect, useState } from "react";
export type InsightScope =
  | "student"
  | "course"
  | "cohort"
  | "department"
  | "college"
  | "university";

interface Props {
  scopeType: InsightScope;
  scopeId: string;
  session: string;
  semester: "first" | "second";
  /** Show the "Generate insight" action (caller has already verified access). */
  canGenerate?: boolean;
  title?: string;
}

interface CachedInsight {
  insightText: string;
  generatedAt: string;
  stale: boolean;
  modelUsed: string;
}

/**
 * Displays a cached LLM insight and, for permitted roles, a button to
 * (re)generate it. Never calls the LLM on mount — only reads the cache; the
 * generate button is an explicit user action, never automatic.
 */
export default function InsightCard({
  scopeType,
  scopeId,
  session,
  semester,
  canGenerate = false,
  title = "AI insight",
}: Props) {
  const [insight, setInsight] = useState<CachedInsight | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qs = new URLSearchParams({ scopeType, scopeId, session, semester }).toString();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/insights?${qs}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? "Failed to load insight");
        setInsight(data.insight);
        setError(null);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [qs]);

  async function generate() {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/insights/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scopeType, scopeId, session, semester }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to generate insight");
      if (data.insight) {
        setInsight({
          insightText: data.insight,
          generatedAt: new Date().toISOString(),
          stale: false,
          modelUsed: "",
        });
      } else if (data.message) {
        setError(data.message);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
          {title}
        </h3>
        {canGenerate && (
          <button
            onClick={generate}
            disabled={generating}
            className="rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-50 dark:border-white/20 dark:hover:bg-white/10"
          >
            {generating ? "Generating…" : insight ? "Regenerate" : "Generate insight"}
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-black/40 dark:text-white/40">Loading…</p>
      ) : insight ? (
        <div className="space-y-1">
          <p className="text-sm leading-relaxed">{insight.insightText}</p>
          {insight.stale && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              This insight may be out of date — newer results have been recorded.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-black/40 dark:text-white/40">
          {error ?? "No insight generated yet."}
        </p>
      )}
    </div>
  );
}
