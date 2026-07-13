"use client";

import { useActionState, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
  approveStudentClaim,
  rejectStudentClaim,
  approveStaffRequest,
  rejectStaffRequest,
  setCollegeOfficer,
  type RequestActionResult,
} from "./actions";

const initial: RequestActionResult | null = null;

export interface ClaimItem {
  clerkUserId: string;
  name: string;
  email: string;
  matricNo: string;
  claimedName: string;
  departmentLabel: string;
  level: number;
  session: string;
}
export interface StaffRequestItem {
  clerkUserId: string;
  name: string;
  email: string;
  departmentLabel: string;
  subrole: "lecturer" | "hod";
  note: string | null;
}
export interface UserOption {
  clerkUserId: string;
  label: string;
}
export interface CollegeOfficerRow {
  collegeId: string;
  label: string;
  currentOfficerId: string | null;
  currentOfficerLabel: string | null;
}

export function ClaimsList({ items }: { items: ClaimItem[] }) {
  return (
    <div className="space-y-3">
      {items.map((c, i) => (
        <Card key={c.clerkUserId} delay={i * 0.04}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">{c.claimedName} <span className="font-mono text-sm text-black/50 dark:text-white/50">{c.matricNo}</span></p>
              <p className="text-sm text-black/60 dark:text-white/60">{c.name} · {c.email}</p>
              <p className="mt-1 text-xs text-black/50 dark:text-white/50">
                {c.departmentLabel} · {c.level}L · {c.session}
              </p>
            </div>
            <ApproveRejectButtons
              clerkUserId={c.clerkUserId}
              approve={approveStudentClaim}
              reject={rejectStudentClaim}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function StaffRequestsList({ items }: { items: StaffRequestItem[] }) {
  return (
    <div className="space-y-3">
      {items.map((r, i) => (
        <Card key={r.clerkUserId} delay={i * 0.04}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">{r.name} <span className="text-sm capitalize text-black/50 dark:text-white/50">· {r.subrole}</span></p>
              <p className="text-sm text-black/60 dark:text-white/60">{r.email}</p>
              <p className="mt-1 text-xs text-black/50 dark:text-white/50">{r.departmentLabel}</p>
              {r.note && <p className="mt-1 text-xs italic text-black/50 dark:text-white/50">&ldquo;{r.note}&rdquo;</p>}
            </div>
            <ApproveRejectButtons
              clerkUserId={r.clerkUserId}
              approve={approveStaffRequest}
              reject={rejectStaffRequest}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}

function ApproveRejectButtons({
  clerkUserId,
  approve,
  reject,
}: {
  clerkUserId: string;
  approve: (prev: RequestActionResult | null, fd: FormData) => Promise<RequestActionResult>;
  reject: (prev: RequestActionResult | null, fd: FormData) => Promise<RequestActionResult>;
}) {
  const [approveState, approveAction, approving] = useActionState(approve, initial);
  const [rejectState, rejectAction, rejecting] = useActionState(reject, initial);
  const state = approveState ?? rejectState;

  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <div className="flex gap-2">
        <form action={rejectAction}>
          <input type="hidden" name="clerkUserId" value={clerkUserId} />
          <Button type="submit" variant="secondary" size="sm" disabled={approving || rejecting}>
            {rejecting ? "…" : "Reject"}
          </Button>
        </form>
        <form action={approveAction}>
          <input type="hidden" name="clerkUserId" value={clerkUserId} />
          <Button type="submit" size="sm" disabled={approving || rejecting}>
            {approving ? "…" : "Approve"}
          </Button>
        </form>
      </div>
      {state && <span className={`text-xs ${state.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{state.message}</span>}
    </div>
  );
}

export function CollegeOfficersPanel({
  colleges,
  users,
}: {
  colleges: CollegeOfficerRow[];
  users: UserOption[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {colleges.map((c, i) => (
        <Card key={c.collegeId} delay={i * 0.04}>
          <OfficerRow college={c} users={users} />
        </Card>
      ))}
    </div>
  );
}

function OfficerRow({ college, users }: { college: CollegeOfficerRow; users: UserOption[] }) {
  const [state, action, pending] = useActionState(setCollegeOfficer, initial);
  const [selected, setSelected] = useState(college.currentOfficerId ?? "");

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="collegeId" value={college.collegeId} />
      <p className="font-medium">{college.label}</p>
      <p className="text-xs text-black/50 dark:text-white/50">
        {college.currentOfficerLabel ? `Officer: ${college.currentOfficerLabel}` : "No officer — super-admin only"}
      </p>
      <select
        name="clerkUserId"
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="w-full rounded-md border border-black/15 bg-white/70 px-2 py-1.5 text-sm backdrop-blur-sm dark:border-white/20 dark:bg-white/5"
      >
        <option value="">— No officer (super-admin only) —</option>
        {users.map((u) => (
          <option key={u.clerkUserId} value={u.clerkUserId}>{u.label}</option>
        ))}
      </select>
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      {state && <span className={`ml-2 text-xs ${state.ok ? "text-emerald-600" : "text-red-600"}`}>{state.message}</span>}
    </form>
  );
}
