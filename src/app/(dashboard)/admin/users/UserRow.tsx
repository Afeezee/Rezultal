"use client";

import { useActionState, useState } from "react";
import type { Role } from "@/lib/roles";
import {
  approveMatricClaim,
  approveStaffRequest,
  rejectMatricClaim,
  rejectStaffRequest,
  setUserRole,
  type UserActionResult,
} from "./actions";

export interface DepartmentOption {
  id: string;
  name: string;
}

export interface UserListItem {
  clerkUserId: string;
  name: string;
  email: string;
  role: Role | null;
  roleStatus: "pending_staff" | "rejected" | null;
  matricClaim: string | null;
  staffDepartment: string | null;
  staffSubrole: "lecturer" | "hod" | null;
  studentMatric: string | null;
}

const initial: UserActionResult | null = null;

function RoleBadge({ user }: { user: UserListItem }) {
  if (user.role) {
    return (
      <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-medium capitalize dark:bg-white/10">
        {user.role}
        {user.staffSubrole ? ` · ${user.staffSubrole}` : ""}
      </span>
    );
  }
  if (user.roleStatus === "pending_staff") {
    return (
      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
        Pending approval
      </span>
    );
  }
  if (user.roleStatus === "rejected") {
    return (
      <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
        Declined
      </span>
    );
  }
  return (
    <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-medium dark:bg-white/10">
      No role
    </span>
  );
}

export function UserRow({ user, departments }: { user: UserListItem; departments: DepartmentOption[] }) {
  const [approveState, approveAction, approving] = useActionState(approveStaffRequest, initial);
  const [rejectState, rejectAction, rejecting] = useActionState(rejectStaffRequest, initial);
  const [changeState, changeAction, changing] = useActionState(setUserRole, initial);
  const [claimApproveState, claimApproveAction, claimApproving] = useActionState(approveMatricClaim, initial);
  const [claimRejectState, claimRejectAction, claimRejecting] = useActionState(rejectMatricClaim, initial);
  const [editing, setEditing] = useState(false);
  const [nextRole, setNextRole] = useState<Role>(user.role ?? "staff");

  const isPending = user.roleStatus === "pending_staff" && user.role !== "staff";
  const hasClaim = !!user.matricClaim && !user.studentMatric;

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{user.name}</p>
          <p className="text-sm text-black/60 dark:text-white/60">{user.email}</p>
          {user.staffDepartment && (
            <p className="text-xs text-black/50 dark:text-white/50">
              Dept: {user.staffDepartment}
            </p>
          )}
          {user.studentMatric && (
            <p className="text-xs text-black/50 dark:text-white/50">
              Matric: {user.studentMatric}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <RoleBadge user={user} />
          {!isPending && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
            >
              {editing ? "Cancel" : "Change role"}
            </button>
          )}
        </div>
      </div>

      {hasClaim && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-black/10 pt-3 dark:border-white/10">
          <p className="text-sm">
            Claims matric{" "}
            <span className="font-mono font-medium">{user.matricClaim}</span>
          </p>
          <form action={claimApproveAction}>
            <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
            <button
              disabled={claimApproving}
              className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {claimApproving ? "Linking…" : "Approve & link"}
            </button>
          </form>
          <form action={claimRejectAction}>
            <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
            <button
              disabled={claimRejecting}
              className="rounded-md border border-red-500/30 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
            >
              {claimRejecting ? "Declining…" : "Decline"}
            </button>
          </form>
        </div>
      )}

      {isPending && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-black/10 pt-3 dark:border-white/10">
          <form action={approveAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
            <label className="flex flex-col text-xs">
              Department
              <select
                name="departmentId"
                required
                className="mt-0.5 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-xs">
              Subrole
              <select
                name="subrole"
                required
                defaultValue="lecturer"
                className="mt-0.5 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
              >
                <option value="lecturer">Lecturer</option>
                <option value="hod">HOD</option>
              </select>
            </label>
            <button
              disabled={approving}
              className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {approving ? "Approving…" : "Approve"}
            </button>
          </form>
          <form action={rejectAction}>
            <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
            <button
              disabled={rejecting}
              className="rounded-md border border-red-500/30 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
            >
              {rejecting ? "Declining…" : "Decline"}
            </button>
          </form>
        </div>
      )}

      {editing && !isPending && (
        <form
          action={changeAction}
          className="mt-3 flex flex-wrap items-end gap-2 border-t border-black/10 pt-3 dark:border-white/10"
        >
          <input type="hidden" name="clerkUserId" value={user.clerkUserId} />
          <label className="flex flex-col text-xs">
            Role
            <select
              name="role"
              value={nextRole}
              onChange={(e) => setNextRole(e.target.value as Role)}
              className="mt-0.5 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
            >
              <option value="student">Student</option>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          {nextRole === "staff" && (
            <>
              <label className="flex flex-col text-xs">
                Department
                <select
                  name="departmentId"
                  required
                  defaultValue=""
                  className="mt-0.5 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
                >
                  <option value="" disabled>
                    Select…
                  </option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col text-xs">
                Subrole
                <select
                  name="subrole"
                  required
                  defaultValue={user.staffSubrole ?? "lecturer"}
                  className="mt-0.5 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
                >
                  <option value="lecturer">Lecturer</option>
                  <option value="hod">HOD</option>
                </select>
              </label>
            </>
          )}
          <button
            disabled={changing}
            className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
          >
            {changing ? "Saving…" : "Save"}
          </button>
        </form>
      )}

      {(approveState || rejectState || changeState || claimApproveState || claimRejectState) && (
        <p
          className={`mt-2 text-sm ${
            (approveState ?? rejectState ?? changeState ?? claimApproveState ?? claimRejectState)?.ok
              ? "text-emerald-600"
              : "text-red-600"
          }`}
        >
          {(approveState ?? rejectState ?? changeState ?? claimApproveState ?? claimRejectState)?.message}
        </p>
      )}
    </div>
  );
}
