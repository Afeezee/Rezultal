"use client";

import { useActionState } from "react";
import {
  assignLecturer,
  enrolClass,
  removeAssignment,
  type CourseActionResult,
} from "./actions";

export interface StaffOption {
  id: string;
  label: string; // "Dr. X (Computer Science, HOD)" etc.
}

export interface ClassOption {
  id: string;
  label: string; // "100L · 2023 entry · Computer Science"
}

export interface OfferingInfo {
  session: string;
  semester: "first" | "second";
  enrolled: number;
  lecturers: { assignmentId: string; label: string }[];
}

export interface CourseInfo {
  id: string;
  code: string;
  title: string;
  departmentName: string;
  offerings: OfferingInfo[];
}

const initial: CourseActionResult | null = null;

function Msg({ state }: { state: CourseActionResult | null }) {
  if (!state) return null;
  return (
    <p className={`mt-1 text-xs ${state.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
      {state.message}
    </p>
  );
}

function RemoveButton({ assignmentId }: { assignmentId: string }) {
  const [state, action, pending] = useActionState(removeAssignment, initial);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <button
        disabled={pending}
        title="Remove this lecturer from the offering"
        className="ml-1 text-red-500 hover:text-red-700 disabled:opacity-50"
      >
        ✕
      </button>
      {state && !state.ok && <Msg state={state} />}
    </form>
  );
}

export function CourseCard({
  course,
  staffOptions,
  classOptions,
}: {
  course: CourseInfo;
  staffOptions: StaffOption[];
  classOptions: ClassOption[];
}) {
  const [assignState, assignAction, assigning] = useActionState(assignLecturer, initial);
  const [enrolState, enrolAction, enrolling] = useActionState(enrolClass, initial);

  const inputCls =
    "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-semibold">
            {course.code} <span className="font-normal">— {course.title}</span>
          </p>
          <p className="text-xs text-black/50 dark:text-white/50">{course.departmentName}</p>
        </div>
      </div>

      {course.offerings.length > 0 ? (
        <div className="mt-3 space-y-2">
          {course.offerings.map((o) => (
            <div
              key={`${o.session}-${o.semester}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-black/[.03] px-3 py-2 text-sm dark:bg-white/[.06]"
            >
              <span className="font-medium">
                {o.session} · {o.semester === "first" ? "1st" : "2nd"} semester
              </span>
              <span className="text-black/50 dark:text-white/50">{o.enrolled} enrolled</span>
              <span className="flex flex-wrap items-center gap-2">
                {o.lecturers.length === 0 ? (
                  <span className="text-amber-600 dark:text-amber-400">no lecturer assigned</span>
                ) : (
                  o.lecturers.map((l) => (
                    <span
                      key={l.assignmentId}
                      className="inline-flex items-center rounded-full bg-black/5 px-2 py-0.5 text-xs dark:bg-white/10"
                    >
                      {l.label}
                      <RemoveButton assignmentId={l.assignmentId} />
                    </span>
                  ))
                )}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-black/40 dark:text-white/40">No offerings yet.</p>
      )}

      <div className="mt-4 grid gap-4 border-t border-black/10 pt-4 dark:border-white/10 lg:grid-cols-2">
        <form action={assignAction} className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
            Assign lecturer
          </p>
          <input type="hidden" name="courseId" value={course.id} />
          <div className="flex flex-wrap gap-2">
            <select name="staffId" required className={`${inputCls} min-w-44 flex-1`}>
              <option value="">Lecturer…</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <input
              name="session"
              placeholder="2024/2025"
              required
              pattern="\d{4}/\d{4}"
              className={`${inputCls} w-28`}
            />
            <select name="semester" required className={inputCls}>
              <option value="first">First</option>
              <option value="second">Second</option>
            </select>
            <button
              disabled={assigning}
              className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {assigning ? "Assigning…" : "Assign"}
            </button>
          </div>
          <Msg state={assignState} />
        </form>

        <form action={enrolAction} className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
            Enrol a class
          </p>
          <input type="hidden" name="courseId" value={course.id} />
          <div className="flex flex-wrap gap-2">
            <select name="classId" required className={`${inputCls} min-w-44 flex-1`}>
              <option value="">Class…</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              name="session"
              placeholder="2024/2025"
              required
              pattern="\d{4}/\d{4}"
              className={`${inputCls} w-28`}
            />
            <select name="semester" required className={inputCls}>
              <option value="first">First</option>
              <option value="second">Second</option>
            </select>
            <button
              disabled={enrolling}
              className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {enrolling ? "Enrolling…" : "Enrol"}
            </button>
          </div>
          <Msg state={enrolState} />
        </form>
      </div>
    </div>
  );
}
