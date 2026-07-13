"use client";

import { useActionState } from "react";
import { withdrawStaffRequest, type RequestResult } from "@/app/(dashboard)/staff/actions";
import { PendingBanner } from "@/components/ui/PendingBanner";
import { Button } from "@/components/ui/Button";

const initial: RequestResult | null = null;

export function StaffRequestStatus({
  subrole,
  departmentLabel,
  rejected,
}: {
  subrole: "lecturer" | "hod";
  departmentLabel: string;
  rejected?: boolean;
}) {
  const [state, action, pending] = useActionState(withdrawStaffRequest, initial);

  if (rejected) {
    return (
      <PendingBanner tone="warning" title="Your last staff request was declined">
        <p>You can submit a new request below if this was a mistake.</p>
      </PendingBanner>
    );
  }

  return (
    <PendingBanner tone="warning" title="Your staff request is awaiting admin review">
      <p>
        Requested as <strong className="capitalize">{subrole}</strong> in <strong>{departmentLabel}</strong>.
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
