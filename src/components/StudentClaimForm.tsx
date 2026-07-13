"use client";

import { useActionState } from "react";
import { motion } from "framer-motion";
import { submitStudentClaim, type ClaimResult } from "@/app/(dashboard)/student/actions";
import { Button } from "@/components/ui/Button";

const initial: ClaimResult | null = null;
const input =
  "rounded-md border border-black/15 bg-white/70 px-2.5 py-1.5 text-sm backdrop-blur-sm dark:border-white/20 dark:bg-white/5";

export function StudentClaimForm({
  departments,
  defaultSession,
  defaultEmail,
}: {
  departments: { id: string; label: string }[];
  defaultSession: string;
  defaultEmail: string;
}) {
  const [state, action, pending] = useActionState(submitStudentClaim, initial);

  return (
    <motion.form
      action={action}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="surface space-y-3"
    >
      <div>
        <p className="font-semibold">Claim your student account</p>
        <p className="text-sm text-black/60 dark:text-white/60">
          We couldn&apos;t match your sign-up email to an imported record. Type
          your details below — an admin will verify and link your account.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col text-xs">
          Matric number
          <input name="matricNo" required placeholder="U/22/CE/0123" className={`${input} mt-1`} />
        </label>
        <label className="flex flex-col text-xs">
          Full name
          <input name="name" required placeholder="As it appears on your result" className={`${input} mt-1`} />
        </label>
        <label className="flex flex-col text-xs">
          Department
          <select name="departmentId" required defaultValue="" className={`${input} mt-1`}>
            <option value="" disabled>Select…</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs">
          Level
          <select name="level" required defaultValue="" className={`${input} mt-1`}>
            <option value="" disabled>Select…</option>
            {[100, 200, 300, 400, 500].map((l) => (
              <option key={l} value={l}>{l}L</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs">
          Session
          <input name="session" defaultValue={defaultSession} required pattern="\d{4}/\d{4}" className={`${input} mt-1`} />
        </label>
        <label className="flex flex-col text-xs">
          Email
          <input name="email" type="email" defaultValue={defaultEmail} readOnly className={`${input} mt-1 opacity-70`} />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Submit for review"}
        </Button>
        {state && (
          <span className={`text-sm ${state.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
            {state.message}
          </span>
        )}
      </div>
    </motion.form>
  );
}
