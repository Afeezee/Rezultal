"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";

export interface AssignResult {
  ok: boolean;
  message: string;
}
export interface LecturerOption {
  id: string;
  label: string;
}
export interface AssignmentChip {
  id: string;
  lecturer: string;
  session: string;
  semester: string;
}
export interface AssignableCourse {
  courseId: string;
  code: string;
  title: string;
  level: number;
  semester: "first" | "second";
  departmentId: string;
  departmentLabel?: string;
  assignments: AssignmentChip[];
}

type ActionFn = (prev: AssignResult | null, fd: FormData) => Promise<AssignResult>;

const initial: AssignResult | null = null;
const input =
  "rounded-md border border-black/15 bg-white/70 px-2 py-1.5 text-sm backdrop-blur-sm dark:border-white/20 dark:bg-white/5";

/**
 * A table of courses with an inline "assign a lecturer" column — the
 * mechanism a HOD (department-scoped) or admin/college-officer
 * (college-scoped, multi-department) uses to give a lecturer permission to
 * return scores for a cohort-course. Without a row here, a lecturer has
 * nothing to work with and students see no results.
 */
export function CourseAssignmentTable({
  courses,
  lecturersByDepartment,
  defaultSession,
  showDepartmentColumn = false,
  assignAction,
  removeAction,
}: {
  courses: AssignableCourse[];
  lecturersByDepartment: Record<string, LecturerOption[]>;
  defaultSession: string;
  showDepartmentColumn?: boolean;
  assignAction: ActionFn;
  removeAction: ActionFn;
}) {
  if (courses.length === 0) {
    return <p className="text-sm text-black/40 dark:text-white/40">No courses in scope yet.</p>;
  }

  return (
    <div className="surface-table overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-black/5 text-left dark:bg-white/5">
          <tr>
            <th className="px-3 py-2">Course</th>
            {showDepartmentColumn && <th className="px-3 py-2">Department</th>}
            <th className="px-3 py-2">Level · Sem</th>
            <th className="px-3 py-2">Assigned lecturer(s)</th>
            <th className="px-3 py-2">Assign a lecturer</th>
          </tr>
        </thead>
        <tbody>
          {courses.map((c) => (
            <tr key={c.courseId} className="border-t border-black/5 align-top dark:border-white/10">
              <td className="px-3 py-2.5">
                <p className="font-medium">{c.code}</p>
                <p className="text-black/60 dark:text-white/60">{c.title}</p>
              </td>
              {showDepartmentColumn && (
                <td className="px-3 py-2.5 whitespace-nowrap text-black/60 dark:text-white/60">{c.departmentLabel}</td>
              )}
              <td className="px-3 py-2.5 whitespace-nowrap">{c.level}L · {c.semester === "first" ? "1st" : "2nd"}</td>
              <td className="px-3 py-2.5">
                {c.assignments.length === 0 ? (
                  <span className="text-xs text-red-500 dark:text-red-400">Unassigned — no one can return scores</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {c.assignments.map((a) => (
                      <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 text-xs dark:bg-white/10">
                        {a.lecturer} · {a.session} {a.semester === "first" ? "1st" : "2nd"}
                        <RemoveChip assignmentId={a.id} removeAction={removeAction} />
                      </span>
                    ))}
                  </div>
                )}
              </td>
              <td className="px-3 py-2.5">
                <AssignForm
                  courseId={c.courseId}
                  lecturers={lecturersByDepartment[c.departmentId] ?? []}
                  defaultSession={defaultSession}
                  defaultSemester={c.semester}
                  assignAction={assignAction}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AssignForm({
  courseId,
  lecturers,
  defaultSession,
  defaultSemester,
  assignAction,
}: {
  courseId: string;
  lecturers: LecturerOption[];
  defaultSession: string;
  defaultSemester: "first" | "second";
  assignAction: ActionFn;
}) {
  const [state, action, pending] = useActionState(assignAction, initial);

  if (lecturers.length === 0) {
    return <span className="text-xs text-black/40 dark:text-white/40">No lecturers in this department yet.</span>;
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="courseId" value={courseId} />
      <select name="staffId" required className={`${input} w-36`}>
        <option value="">Lecturer…</option>
        {lecturers.map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </select>
      <input name="session" defaultValue={defaultSession} required pattern="\d{4}/\d{4}" className={`${input} w-24`} />
      <select name="semester" defaultValue={defaultSemester} className={`${input} w-20`}>
        <option value="first">1st</option>
        <option value="second">2nd</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Assign"}
      </Button>
      {state && !state.ok && <span className="w-full text-xs text-red-600 dark:text-red-400">{state.message}</span>}
    </form>
  );
}

function RemoveChip({ assignmentId, removeAction }: { assignmentId: string; removeAction: ActionFn }) {
  const [, action, pending] = useActionState(removeAction, initial);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <button disabled={pending} title="Remove" className="text-red-500 hover:text-red-700 disabled:opacity-50">✕</button>
    </form>
  );
}
