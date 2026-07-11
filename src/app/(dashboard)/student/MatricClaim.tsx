"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { claimMatric, type RequestResult } from "./actions";

const initial: RequestResult | null = null;

/**
 * Primary path for a new student: enter your matric number. If the email on
 * your student record matches your account, you're linked instantly;
 * otherwise the claim goes to an admin for one-click approval.
 */
export function MatricClaim({ pendingClaim }: { pendingClaim: string | null }) {
  const [state, formAction, pending] = useActionState(claimMatric, initial);
  const router = useRouter();

  // Instant-verify path: refresh so the dashboard renders with the new link.
  useEffect(() => {
    if (state?.ok && state.message.startsWith("Verified")) {
      router.refresh();
    }
  }, [state, router]);

  if (pendingClaim && !state) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/30">
        <p className="font-medium">Matric claim pending verification</p>
        <p className="mt-1 text-black/70 dark:text-white/70">
          You claimed <span className="font-mono">{pendingClaim}</span>. An
          admin will verify it shortly — your results appear here the moment
          it&apos;s approved.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/10">
      <p className="text-sm font-medium">Link your student record</p>
      <p className="mt-1 text-sm text-black/60 dark:text-white/60">
        Enter your matric number. If the email on your student record matches
        this account, you&apos;re in immediately — otherwise an admin verifies
        the claim first.
      </p>
      <form action={formAction} className="mt-3 flex flex-wrap gap-2">
        <input
          name="matricNo"
          placeholder="e.g. CSC/23/001"
          required
          className="flex-1 min-w-48 rounded-md border border-black/15 bg-transparent px-3 py-2 text-sm dark:border-white/20"
        />
        <button
          disabled={pending}
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Checking…" : "Link my results"}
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
