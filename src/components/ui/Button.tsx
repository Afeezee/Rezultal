"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { motion } from "framer-motion";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md";

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | "onDrag"
  | "onDragStart"
  | "onDragEnd"
  | "onAnimationStart"
  | "onAnimationEnd"
  | "onAnimationIteration"
>;

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-brand text-brand-foreground shadow-md shadow-brand/25 hover:shadow-lg hover:shadow-brand/35",
  secondary:
    "border border-black/15 bg-white/60 backdrop-blur-sm hover:bg-black/5 dark:border-white/20 dark:bg-white/5 dark:hover:bg-white/10",
  danger: "bg-red-600 text-white shadow-sm shadow-red-600/30 hover:bg-red-700",
  ghost: "hover:bg-black/5 dark:hover:bg-white/10",
};

const SIZES: Record<Size, string> = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-3.5 py-1.5 text-sm",
};

export interface ButtonProps extends NativeButtonProps {
  variant?: Variant;
  size?: Size;
}

/** Shared button with subtle spring hover/tap motion, used across dashboards. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", className = "", children, disabled, ...props }, ref) => (
    <motion.button
      ref={ref}
      disabled={disabled}
      whileHover={disabled ? undefined : { scale: 1.03 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-200 disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  ),
);
Button.displayName = "Button";
