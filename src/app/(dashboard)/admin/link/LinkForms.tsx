"use client";

import { useActionState } from "react";
import { linkStaffAccount, linkStudentAccount, type LinkResult } from "./actions";

const initial: LinkResult | null = null;

export function LinkStudentForm() {
  const [state, formAction, pending] = useActionState(linkStudentAccount, initial);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex gap-2">
        <input
          name="clerkUserId"
          placeholder="Clerk user ID (user_...)"
          required
          className="flex-1 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
        />
        <input
          name="matricNo"
          placeholder="Matric No."
          required
          className="w-40 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
        />
        <button
          disabled={pending}
          className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
        >
          {pending ? "Linking…" : "Link"}
        </button>
      </div>
      {state && (
        <p className={`text-sm ${state.ok ? "text-emerald-600" : "text-red-600"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

export function LinkStaffForm() {
  const [state, formAction, pending] = useActionState(linkStaffAccount, initial);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex gap-2">
        <input
          name="clerkUserId"
          placeholder="Clerk user ID (user_...)"
          required
          className="flex-1 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
        />
        <input
          name="staffId"
          placeholder="Staff record ID"
          required
          className="w-64 rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20"
        />
        <button
          disabled={pending}
          className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
        >
          {pending ? "Linking…" : "Link"}
        </button>
      </div>
      {state && (
        <p className={`text-sm ${state.ok ? "text-emerald-600" : "text-red-600"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
