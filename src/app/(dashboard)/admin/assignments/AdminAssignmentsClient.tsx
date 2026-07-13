"use client";

import { useMemo, useState } from "react";
import {
  CourseAssignmentTable,
  type AssignableCourse,
  type AssignResult,
  type LecturerOption,
} from "@/components/CourseAssignmentTable";

export interface DeptFilterOption {
  id: string;
  label: string;
}

type ActionFn = (prev: AssignResult | null, fd: FormData) => Promise<AssignResult>;

export function AdminAssignmentsClient({
  courses,
  departments,
  lecturersByDepartment,
  defaultSession,
  assignAction,
  removeAction,
}: {
  courses: AssignableCourse[];
  departments: DeptFilterOption[];
  lecturersByDepartment: Record<string, LecturerOption[]>;
  defaultSession: string;
  assignAction: ActionFn;
  removeAction: ActionFn;
}) {
  const [deptFilter, setDeptFilter] = useState<string>("");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  const filtered = useMemo(
    () =>
      courses.filter(
        (c) =>
          (!deptFilter || c.departmentId === deptFilter) &&
          (!unassignedOnly || c.assignments.length === 0),
      ),
    [courses, deptFilter, unassignedOnly],
  );

  const unassignedCount = courses.filter((c) => c.assignments.length === 0).length;
  const input =
    "rounded-md border border-black/15 bg-white/70 px-2.5 py-1.5 text-sm backdrop-blur-sm dark:border-white/20 dark:bg-white/5";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex flex-col text-xs">
          Department
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className={`${input} mt-1`}>
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="mt-4 flex items-center gap-2">
          <input type="checkbox" checked={unassignedOnly} onChange={(e) => setUnassignedOnly(e.target.checked)} />
          Unassigned only
          {unassignedCount > 0 && (
            <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
              {unassignedCount}
            </span>
          )}
        </label>
      </div>

      <CourseAssignmentTable
        courses={filtered}
        lecturersByDepartment={lecturersByDepartment}
        defaultSession={defaultSession}
        showDepartmentColumn={!deptFilter}
        assignAction={assignAction}
        removeAction={removeAction}
      />
    </div>
  );
}
