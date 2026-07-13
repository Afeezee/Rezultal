"use client";

import { useActionState } from "react";
import { withdrawStudentClaim, type ClaimResult } from "@/app/(dashboard)/student/actions";
import { PendingBanner } from "@/components/ui/PendingBanner";
import { Button } from "@/components/ui/Button";

const initial: ClaimResult | null = null;

export function StudentClaimStatus({ matricNo, name }: { matricNo: string; name: string }) {
  const [state, action, pending] = useActionState(withdrawStudentClaim, initial);

  return (
    <PendingBanner tone="warning" title="Your claim is awaiting admin review">
      <p>
        Submitted as <strong>{name}</strong> · <span className="font-mono">{matricNo}</span>. You&apos;ll
        get access as soon as it&apos;s approved.
      </p>
      <form action={action} className="mt-3">
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>
          {pending ? "Withdrawing…" : "Withdraw & edit"}
        </Button>
        {state && !state.ok && <span className="ml-2 text-xs text-red-600">{state.message}</span>}
      </form>
    </PendingBanner>
  );
}
