"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { motion } from "framer-motion";

type NativeDivProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  | "onDrag"
  | "onDragStart"
  | "onDragEnd"
  | "onAnimationStart"
  | "onAnimationEnd"
  | "onAnimationIteration"
>;

export interface CardProps extends NativeDivProps {
  /** Lift + glow on hover — use for clickable/linkable cards. */
  hover?: boolean;
  /** Stagger delay (seconds) for lists of cards. */
  delay?: number;
}

/**
 * Shared "surface" card: soft border, subtle glass blur, fades/slides in on
 * mount. Used in place of the old repeated `rounded-lg border ...` div.
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className = "", hover = false, delay = 0, children, ...props }, ref) => (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={hover ? { y: -4 } : undefined}
      className={`group relative rounded-xl border border-black/10 bg-white/70 p-4 shadow-sm shadow-black/[0.03] backdrop-blur-sm transition-shadow duration-300 dark:border-white/10 dark:bg-white/[0.04] dark:shadow-none ${hover ? "hover:border-brand/40 hover:shadow-lg hover:shadow-brand/10" : ""} ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  ),
);
Card.displayName = "Card";
