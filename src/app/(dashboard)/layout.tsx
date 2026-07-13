import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { getRole } from "@/lib/roles";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/import", label: "Workbook import" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/audit", label: "Audit log" },
];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const role = await getRole();

  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-black/10 dark:border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Logo />
          <div className="flex items-center gap-4">
            {role && (
              <span className="rounded-full bg-black/5 px-3 py-1 text-xs font-medium uppercase tracking-wide dark:bg-white/10">
                {role}
              </span>
            )}
            <ThemeToggle />
            <UserButton />
          </div>
        </div>
        {role === "admin" && (
          <nav className="mx-auto flex max-w-6xl gap-4 px-6 pb-3 text-sm">
            {ADMIN_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-black/60 hover:text-foreground dark:text-white/60"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {children}
      </main>
    </div>
  );
}
