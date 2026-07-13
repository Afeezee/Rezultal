"use client";

import { motion } from "framer-motion";

/**
 * Consistent animated page title + subtitle, optionally with a right-aligned
 * action slot (a button/link). Use at the top of every dashboard page.
 */
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <h1 className="bg-gradient-to-r from-foreground to-brand bg-clip-text text-2xl font-semibold tracking-tight text-transparent">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-black/60 dark:text-white/60">{subtitle}</p>}
      </motion.div>
      {action && (
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
        >
          {action}
        </motion.div>
      )}
    </div>
  );
}
