"use client";

import { useActionState, useState } from "react";
import { createCourse, deleteCourse, type CourseResult } from "./actions";

export interface DeptOption {
  id: string;
  code: string;
  name: string;
  collegeCode: string;
}
export interface CourseItem {
  id: string;
  code: string;
  title: string;
  creditUnits: number;
  level: number;
  semester: "first" | "second";
  departmentId: string;
  enrolmentCount: number;
}

const initial: CourseResult | null = null;
const input = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

export function CourseCatalogue({
  departments,
  courses,
}: {
  departments: DeptOption[];
  courses: CourseItem[];
}) {
  const [createState, createAction, creating] = useActionState(createCourse, initial);
  const [deptFilter, setDeptFilter] = useState<string>(departments[0]?.id ?? "");

  const shown = courses.filter((c) => c.departmentId === deptFilter);

  return (
    <div className="space-y-6">
      <form action={createAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-black/10 p-4 dark:border-white/10">
        <p className="w-full text-sm font-medium">Add a course</p>
        <label className="flex flex-col text-xs">Department
          <select name="departmentId" required className={`${input} mt-0.5`} defaultValue={deptFilter}>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.collegeCode}·{d.code} — {d.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">Code
          <input name="code" required placeholder="CPE301" className={`${input} mt-0.5 w-28`} />
        </label>
        <label className="flex flex-col text-xs">Title
          <input name="title" required placeholder="Digital Systems" className={`${input} mt-0.5 w-48`} />
        </label>
        <label className="flex flex-col text-xs">Units
          <input name="creditUnits" type="number" min={1} max={12} defaultValue={3} required className={`${input} mt-0.5 w-16`} />
        </label>
        <label className="flex flex-col text-xs">Level
          <select name="level" required className={`${input} mt-0.5`}>
            {[100, 200, 300, 400, 500].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">Semester
          <select name="semester" required className={`${input} mt-0.5`}>
            <option value="first">First</option>
            <option value="second">Second</option>
          </select>
        </label>
        <button disabled={creating} className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50">
          {creating ? "Adding…" : "Add"}
        </button>
        {createState && <p className={`w-full text-sm ${createState.ok ? "text-emerald-600" : "text-red-600"}`}>{createState.message}</p>}
      </form>

      <div className="space-y-3">
        <label className="text-sm">Department:{" "}
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className={input}>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.collegeCode}·{d.code}</option>)}
          </select>
        </label>
        {shown.length === 0 ? (
          <p className="text-sm text-black/40 dark:text-white/40">No courses in this department yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/5">
                <tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Units</th><th className="px-3 py-2">Level</th><th className="px-3 py-2">Sem</th><th className="px-3 py-2">Enrolled</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-t border-black/5 dark:border-white/10">
                    <td className="px-3 py-1.5 font-medium">{c.code}</td>
                    <td className="px-3 py-1.5">{c.title}</td>
                    <td className="px-3 py-1.5">{c.creditUnits}</td>
                    <td className="px-3 py-1.5">{c.level}</td>
                    <td className="px-3 py-1.5 capitalize">{c.semester}</td>
                    <td className="px-3 py-1.5">{c.enrolmentCount}</td>
                    <td className="px-3 py-1.5 text-right">
                      {c.enrolmentCount === 0 && <DeleteButton courseId={c.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function DeleteButton({ courseId }: { courseId: string }) {
  const [state, action, pending] = useActionState(deleteCourse, initial);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="courseId" value={courseId} />
      <button disabled={pending} className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50">
        {pending ? "…" : "delete"}
      </button>
      {state && !state.ok && <span className="ml-1 text-xs text-red-600">{state.message}</span>}
    </form>
  );
}
