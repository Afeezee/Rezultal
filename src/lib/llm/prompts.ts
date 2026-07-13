import type { ChatMessage } from "./groq";

// The LLM receives ONLY pre-computed aggregate statistics — never raw scores,
// never arithmetic to perform.

export interface AggregateInsightData {
  session: string;
  semester: "first" | "second";
  meanScore: number | null;
  passRate: number | null;
  gradeDistribution: Record<string, number>;
  trendDelta?: number | null;
}
export interface CourseInsightData extends AggregateInsightData {
  courseCode: string;
  courseTitle: string;
}
export interface ScopeInsightData extends AggregateInsightData {
  scopeLabel: string;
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

const distStr = (d: Record<string, number>) =>
  Object.entries(d).map(([g, n]) => `${g}:${n}`).join(", ");
const trendStr = (delta: number | null | undefined) =>
  delta == null ? "no previous-semester data"
    : delta === 0 ? "unchanged vs previous semester"
    : `${delta > 0 ? "+" : ""}${delta} in mean vs previous semester`;

export function courseInsightPrompt(d: CourseInsightData): ChatMessage[] {
  return [
    { role: "system", content: `You are an academic analytics assistant writing for a lecturer. Write a 3-4 sentence plain-language summary. ${NO_INVENT}` },
    { role: "user", content: `Course: ${d.courseCode} — ${d.courseTitle}
Session/semester: ${d.session} / ${d.semester}
Mean score: ${d.meanScore ?? "n/a"}
Pass rate: ${d.passRate ?? "n/a"}%
Grade distribution: ${distStr(d.gradeDistribution)}
Comparison to previous semester: ${trendStr(d.trendDelta)}` },
  ];
}

export function scopeInsightPrompt(d: ScopeInsightData): ChatMessage[] {
  return [
    { role: "system", content: `You are an academic analytics assistant writing for a head of department or administrator. Write a concise, analytical 3-4 sentence summary of overall performance. ${NO_INVENT}` },
    { role: "user", content: `Scope: ${d.scopeLabel}
Session/semester: ${d.session} / ${d.semester}
Mean score: ${d.meanScore ?? "n/a"}
Pass rate: ${d.passRate ?? "n/a"}%
Grade distribution: ${distStr(d.gradeDistribution)}
Comparison to previous semester: ${trendStr(d.trendDelta)}` },
  ];
}

export function studentInsightPrompt(d: StudentInsightData): ChatMessage[] {
  return [
    { role: "system", content: `You are a supportive academic advisor writing directly to a student. Write a warm, encouraging, constructive 3-4 sentence summary of their results — not clinical. ${NO_INVENT}` },
    { role: "user", content: `Session/semester: ${d.session} / ${d.semester}
GPA this semester: ${d.gpa}
Cumulative CGPA: ${d.cgpa}
Classification: ${d.classification}
Courses taken: ${d.coursesTaken}
Courses below pass: ${d.coursesBelowPass}` },
  ];
}
