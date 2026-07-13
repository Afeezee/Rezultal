"use client";

import { useActionState } from "react";
import { assignLecturer, removeAssignment, type AssignResult } from "./actions";

export interface LecturerOption {
  id: string;
  label: string;
}
export interface CourseCard {
  courseId: string;
  code: string;
  title: string;
  level: number;
  semester: "first" | "second";
  assignments: { id: string; lecturer: string; session: string; semester: string }[];
}

const initial: AssignResult | null = null;
const input = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

export function Assignments({
  courses,
  lecturers,
  defaultSession,
}: {
  courses: CourseCard[];
  lecturers: LecturerOption[];
  defaultSession: string;
}) {
  return (
    <div className="space-y-4">
      {courses.map((c) => (
        <div key={c.courseId} className="rounded-lg border border-black/10 p-4 dark:border-white/10">
          <p className="font-semibold">
            {c.code} <span className="font-normal">— {c.title}</span>
            <span className="ml-2 text-xs text-black/50 dark:text-white/50">{c.level}L · {c.semester}</span>
          </p>

          {c.assignments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {c.assignments.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 text-xs dark:bg-white/10">
                  {a.lecturer} · {a.session} {a.semester}
                  <RemoveButton assignmentId={a.id} />
                </span>
              ))}
            </div>
          )}

          <AssignForm courseId={c.courseId} lecturers={lecturers} defaultSession={defaultSession} defaultSemester={c.semester} />
        </div>
      ))}
    </div>
  );
}

function AssignForm({
  courseId,
  lecturers,
  defaultSession,
  defaultSemester,
}: {
  courseId: string;
  lecturers: LecturerOption[];
  defaultSession: string;
  defaultSemester: "first" | "second";
}) {
  const [state, action, pending] = useActionState(assignLecturer, initial);
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2 border-t border-black/10 pt-3 dark:border-white/10">
      <input type="hidden" name="courseId" value={courseId} />
      <select name="staffId" required className={input}>
        <option value="">Lecturer…</option>
        {lecturers.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
      <input name="session" defaultValue={defaultSession} required pattern="\d{4}/\d{4}" className={`${input} w-28`} />
      <select name="semester" defaultValue={defaultSemester} className={input}>
        <option value="first">First</option>
        <option value="second">Second</option>
      </select>
      <button disabled={pending} className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50">
        {pending ? "Assigning…" : "Assign"}
      </button>
      {state && <span className={`text-xs ${state.ok ? "text-emerald-600" : "text-red-600"}`}>{state.message}</span>}
    </form>
  );
}

function RemoveButton({ assignmentId }: { assignmentId: string }) {
  const [, action, pending] = useActionState(removeAssignment, initial);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <button disabled={pending} title="Remove" className="text-red-500 hover:text-red-700 disabled:opacity-50">✕</button>
    </form>
  );
}
