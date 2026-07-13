"use client";

import { motion } from "framer-motion";

const TONES = {
  info: "border-brand/30 bg-brand/[0.06] text-foreground",
  warning:
    "border-amber-400/40 bg-amber-400/[0.08] text-amber-800 dark:text-amber-300",
  success:
    "border-emerald-400/40 bg-emerald-400/[0.08] text-emerald-800 dark:text-emerald-300",
} as const;

/** Animated inline banner for pending/awaiting-review states. */
export function PendingBanner({
  tone = "info",
  title,
  children,
}: {
  tone?: keyof typeof TONES;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35 }}
      className={`rounded-xl border p-4 ${TONES[tone]}`}
    >
      <div className="flex items-center gap-2">
        <motion.span
          className="inline-block h-2 w-2 shrink-0 rounded-full bg-current"
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
        <p className="font-medium">{title}</p>
      </div>
      {children && <div className="mt-2 text-sm opacity-90">{children}</div>}
    </motion.div>
  );
}
