"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

/** Admin nav link with an animated underline that slides to the active item. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href);

  return (
    <Link
      href={href}
      className={`relative shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors ${
        active
          ? "text-foreground"
          : "text-black/60 hover:text-foreground dark:text-white/60"
      }`}
    >
      {children}
      {active && (
        <motion.span
          layoutId="admin-nav-underline"
          className="absolute inset-x-2 -bottom-[1px] h-0.5 rounded-full bg-gradient-to-r from-brand to-brand-2"
          transition={{ type: "spring", stiffness: 500, damping: 35 }}
        />
      )}
    </Link>
  );
}
