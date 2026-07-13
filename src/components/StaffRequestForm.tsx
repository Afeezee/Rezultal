"use client";

import { useActionState } from "react";
import { motion } from "framer-motion";
import { submitStaffRequest, type RequestResult } from "@/app/(dashboard)/staff/actions";
import { Button } from "@/components/ui/Button";

const initial: RequestResult | null = null;
const input =
  "rounded-md border border-black/15 bg-white/70 px-2.5 py-1.5 text-sm backdrop-blur-sm dark:border-white/20 dark:bg-white/5";

export function StaffRequestForm({ departments }: { departments: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(submitStaffRequest, initial);

  return (
    <motion.form
      action={action}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="surface max-w-lg space-y-3"
    >
      <div>
        <p className="font-semibold">Request staff access</p>
        <p className="text-sm text-black/60 dark:text-white/60">
          Ask to be set up as a lecturer or HOD in your department. An admin
          reviews every request before access is granted.
        </p>
      </div>

      <label className="flex flex-col text-xs">
        Department
        <select name="departmentId" required defaultValue="" className={`${input} mt-1`}>
          <option value="" disabled>Select…</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-1.5 text-xs">
        <legend className="mb-0.5">Role</legend>
        <label className="flex items-center gap-2 text-sm font-normal">
          <input type="radio" name="subrole" value="lecturer" defaultChecked /> Lecturer
        </label>
        <label className="flex items-center gap-2 text-sm font-normal">
          <input type="radio" name="subrole" value="hod" /> Head of Department
        </label>
      </fieldset>

      <label className="flex flex-col text-xs">
        Note for the admin (optional)
        <textarea name="note" rows={2} className={`${input} mt-1 resize-none`} placeholder="e.g. staff ID, appointment letter reference…" />
      </label>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Submit request"}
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
