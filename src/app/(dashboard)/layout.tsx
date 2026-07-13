import { UserButton } from "@clerk/nextjs";
import { getRole } from "@/lib/roles";
import { currentStaff } from "@/lib/auth/context";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NavLink } from "@/components/NavLink";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/requests", label: "Requests" },
  { href: "/admin/assignments", label: "Lecturer assignments" },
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
  // An admin (e.g. a college officer) may also hold a staff record (HOD or
  // lecturer) — surface a quick link to their staff dashboard/assignments
  // since the coarse Clerk role alone would otherwise hide it entirely.
  const staffRecord = role === "admin" ? await currentStaff() : null;

  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-20 border-b border-black/10 bg-background/80 backdrop-blur-md dark:border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Logo />
          <div className="flex items-center gap-4">
            {staffRecord && (
              <NavLink href="/staff">
                Staff view{staffRecord.subrole === "hod" ? " (HOD)" : ""}
              </NavLink>
            )}
            {role && (
              <span className="rounded-full bg-gradient-to-r from-brand/15 to-brand-2/15 px-3 py-1 text-xs font-medium uppercase tracking-wide text-brand dark:text-brand">
                {role}
              </span>
            )}
            <ThemeToggle />
            <UserButton />
          </div>
        </div>
        {role === "admin" && (
          <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6 pb-3 text-sm">
            {ADMIN_LINKS.map((l) => (
              <NavLink key={l.href} href={l.href}>
                {l.label}
              </NavLink>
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

