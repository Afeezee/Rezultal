"use client";

import { useActionState, useSyncExternalStore } from "react";
import { requestStaffAccess, type RequestResult } from "./actions";

const initial: RequestResult | null = null;
const DISMISS_KEY = "rezultal.staffPromptDismissed";
const DISMISS_EVENT = "rezultal:staff-prompt";

function subscribe(cb: () => void) {
  window.addEventListener(DISMISS_EVENT, cb);
  return () => window.removeEventListener(DISMISS_EVENT, cb);
}
const getSnapshot = () => localStorage.getItem(DISMISS_KEY) === "1";
// Render collapsed on the server so an already-dismissed prompt never flashes.
const getServerSnapshot = () => true;

function setDismissedFlag(value: boolean) {
  if (value) localStorage.setItem(DISMISS_KEY, "1");
  else localStorage.removeItem(DISMISS_KEY);
  window.dispatchEvent(new Event(DISMISS_EVENT));
}

/**
 * Secondary, dismissible prompt for accounts that were auto-assigned the
 * default student role but are actually lecturers/HODs/other staff. Students
 * can close it and get on with linking their matric number.
 */
export function StaffAccessRequest({
  status,
}: {
  status: "pending_staff" | "rejected" | null;
}) {
  const [state, formAction, pending] = useActionState(requestStaffAccess, initial);
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (status === "pending_staff") {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/30">
        <p className="font-medium">Staff access request pending</p>
        <p className="mt-1 text-black/70 dark:text-white/70">
          An administrator will review your request and assign your department.
          You&apos;ll get lecturer/HOD access as soon as it&apos;s approved.
        </p>
      </div>
    );
  }

  if (status === "rejected") {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm dark:border-red-800 dark:bg-red-950/30">
        <p className="font-medium">Staff access request declined</p>
        <p className="mt-1 text-black/70 dark:text-white/70">
          If you believe this is a mistake, please contact your admin office
          directly.
        </p>
      </div>
    );
  }

  if (dismissed) {
    return (
      <p className="text-xs text-black/40 dark:text-white/40">
        Staff member?{" "}
        <button
          type="button"
          onClick={() => setDismissedFlag(false)}
          className="underline hover:text-foreground"
        >
          Request lecturer/HOD access
        </button>
      </p>
    );
  }

  return (
    <div className="relative rounded-lg border border-black/10 p-4 dark:border-white/10">
      <button
        type="button"
        onClick={() => setDismissedFlag(true)}
        aria-label="Dismiss"
        className="absolute right-3 top-3 text-black/40 hover:text-foreground dark:text-white/40"
      >
        ✕
      </button>
      <p className="text-sm font-medium">Not a student?</p>
      <p className="mt-1 text-sm text-black/60 dark:text-white/60">
        If you&apos;re a lecturer, HOD, or other staff member, request an
        upgrade — an admin will approve it and assign your department.
      </p>
      <form action={formAction} className="mt-3">
        <button
          disabled={pending}
          className="rounded-md border border-black/15 px-4 py-2 text-sm font-medium hover:bg-black/5 disabled:opacity-50 dark:border-white/20 dark:hover:bg-white/10"
        >
          {pending ? "Sending…" : "Request staff access"}
        </button>
      </form>
      {state && (
        <p
          className={`mt-2 text-sm ${state.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
