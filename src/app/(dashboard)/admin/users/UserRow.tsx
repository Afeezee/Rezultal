"use client";

import { useActionState, useState } from "react";
import type { Role } from "@/lib/roles";
import { setUserRole, type UserActionResult } from "./actions";

export interface DeptOption { id: string; label: string }
export interface CollegeOption { id: string; label: string }
export interface UserItem {
  clerkUserId: string;
  name: string;
  email: string;
  role: Role | null;
  staffDepartment: string | null;
  staffSubrole: "lecturer" | "hod" | null;
  studentMatric: string | null;
}

const initial: UserActionResult | null = null;
const input = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

export function UserRow({
  user,
  departments,
  colleges,
}: {
  user: UserItem;
  departments: DeptOption[];
  colleges: CollegeOption[];
}) {
  const [state, action, pending] = useActionState(setUserRole, initial);
  const [editing, setEditing] = useState(false);
  const [role, setRole] = useState<Role>(user.role ?? "student");

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{user.name}</p>
          <p className="text-sm text-black/60 dark:text-white/60">{user.email}</p>
          {user.staffDepartment && <p className="text-xs text-black/50 dark:text-white/50">Dept: {user.staffDepartment}</p>}
          {user.studentMatric && <p className="text-xs text-black/50 dark:text-white/50">Matric: {user.studentMatric}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-medium capitalize dark:bg-white/10">
            {user.role ?? "no role"}{user.staffSubrole ? ` · ${user.staffSubrole}` : ""}
          </span>
          <button type="button" onClick={() => setEditing((v) => !v)} className="rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10">
            {editing ? "Cancel" : "Change role"}
          </button>
        </div>
      </div>

      {editing && (
        <form action={action} className="mt-3 flex flex-wrap items-end gap-2 border-t border-black/10 pt-3 dark:border-white/10">
          <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
          <label className="flex flex-col text-xs">Role
            <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={`${input} mt-0.5`}>
              <option value="student">Student</option>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          {role === "staff" && (
            <>
              <label className="flex flex-col text-xs">Department
                <select name="departmentId" required defaultValue="" className={`${input} mt-0.5`}>
                  <option value="" disabled>Select…</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              </label>
              <label className="flex flex-col text-xs">Subrole
                <select name="subrole" required defaultValue={user.staffSubrole ?? "lecturer"} className={`${input} mt-0.5`}>
                  <option value="lecturer">Lecturer</option>
                  <option value="hod">HOD</option>
                </select>
              </label>
            </>
          )}
          {role === "admin" && (
            <label className="flex flex-col text-xs">College scope (optional)
              <select name="officerCollegeId" defaultValue="" className={`${input} mt-0.5`}>
                <option value="">Super-admin (all)</option>
                {colleges.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
          )}
          <button disabled={pending} className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50">
            {pending ? "Saving…" : "Save"}
          </button>
          {state && <span className={`text-sm ${state.ok ? "text-emerald-600" : "text-red-600"}`}>{state.message}</span>}
        </form>
      )}
    </div>
  );
}
