import type { ChatMessage } from "./groq";

// Structured, pre-computed inputs. The LLM NEVER receives raw scores or does
// arithmetic — only these summary figures, which it turns into prose.

export interface AggregateInsightData {
  session: string;
  semester: "first" | "second";
  meanScore: number | null;
  passRate: number | null;
  gradeDistribution: Record<string, number>;
  /** change in mean vs previous semester, if known */
  trendDelta?: number | null;
}

export interface CourseInsightData extends AggregateInsightData {
  courseCode: string;
  courseTitle: string;
}

export interface ScopeInsightData extends AggregateInsightData {
  scopeLabel: string; // e.g. "Department of Computer Science"
}

export interface StudentInsightData {
  session: string;
  semester: "first" | "second";
  gpa: number;
  cgpa: number;
  classification: string;
  coursesTaken: number;
  coursesBelowPass: number;
}

const NO_INVENT =
  "Do not invent numbers not present in the data. Do not perform new calculations. Flag any concerning trend explicitly.";

function distStr(d: Record<string, number>): string {
  return Object.entries(d)
    .map(([g, n]) => `${g}:${n}`)
    .join(", ");
}

function trendStr(delta: number | null | undefined): string {
  if (delta === null || delta === undefined) return "no previous-semester data";
  if (delta === 0) return "unchanged vs previous semester";
  return `${delta > 0 ? "+" : ""}${delta} in mean vs previous semester`;
}

export function courseInsightPrompt(d: CourseInsightData): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are an academic analytics assistant writing for a lecturer. Write a 3-4 sentence plain-language summary. ${NO_INVENT}`,
    },
    {
      role: "user",
      content: `Course: ${d.courseCode} — ${d.courseTitle}
Session/semester: ${d.session} / ${d.semester}
Mean score: ${d.meanScore ?? "n/a"}
Pass rate: ${d.passRate ?? "n/a"}%
Grade distribution: ${distStr(d.gradeDistribution)}
Comparison to previous semester: ${trendStr(d.trendDelta)}`,
    },
  ];
}

export function scopeInsightPrompt(d: ScopeInsightData): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are an academic analytics assistant writing for a head of department / administrator. Write a 3-4 sentence plain-language summary of overall performance. ${NO_INVENT}`,
    },
    {
      role: "user",
      content: `Scope: ${d.scopeLabel}
Session/semester: ${d.session} / ${d.semester}
Mean score: ${d.meanScore ?? "n/a"}
Pass rate: ${d.passRate ?? "n/a"}%
Grade distribution: ${distStr(d.gradeDistribution)}
Comparison to previous semester: ${trendStr(d.trendDelta)}`,
    },
  ];
}

export function studentInsightPrompt(d: StudentInsightData): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are a supportive academic advisor writing directly to a student. Write a 3-4 sentence encouraging, constructive summary of their results — warm, not clinical. ${NO_INVENT}`,
    },
    {
      role: "user",
      content: `Session/semester: ${d.session} / ${d.semester}
GPA this semester: ${d.gpa}
Cumulative CGPA: ${d.cgpa}
Classification: ${d.classification}
Courses taken: ${d.coursesTaken}
Courses below pass: ${d.coursesBelowPass}`,
    },
  ];
}
