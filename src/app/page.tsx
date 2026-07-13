import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

const FEATURES = [
  {
    title: "Built around your own workbook",
    description:
      "Rezultal reads the university's existing semester results workbook directly — one upload per college creates every student, cohort, and enrolment in bulk. No new format to learn.",
    icon: "upload",
  },
  {
    title: "AI-generated insights",
    description:
      "Every department, course, and student gets a plain-English narrative — trends, standouts, and areas that need attention — generated on demand, never guessed.",
    icon: "sparkles",
  },
  {
    title: "At-risk detection",
    description:
      "Rule-based flags catch CGPA drops, low averages, and repeated course failures automatically, so advisors can step in before it's too late.",
    icon: "alert",
  },
  {
    title: "Role-based dashboards",
    description:
      "Students, lecturers, HODs, and admins — including college officers scoped to just their own college — each see exactly what they need, enforced end-to-end, not just hidden in the UI.",
    icon: "layers",
  },
  {
    title: "Auditable by design",
    description:
      "Every correction to a published score and every change to a user's role is logged — who, when, what changed, and why.",
    icon: "shield",
  },
  {
    title: "Instant GPA & classification",
    description:
      "GPA, CGPA, and honours classification are computed the moment results publish, with a fully unit-tested grading engine. Totals and grades are always recomputed — never taken on faith from a spreadsheet.",
    icon: "chart",
  },
] as const;

const STEPS = [
  {
    title: "Sign up",
    description:
      "Create an account with your university email. Most students are linked automatically once their college's workbook is imported; staff request access, approved by an admin.",
  },
  {
    title: "Import the semester workbook",
    description:
      "Once a semester, an admin uploads the college's own results workbook. Rezultal reads it, tolerates real-world messiness, and creates every student, cohort, and enrolment in bulk.",
  },
  {
    title: "Return scores & publish",
    description:
      "Lecturers return scores for their assigned courses — re-upload the filled sheet or use the in-app gradebook. Rezultal recomputes every total and grade, flags anything questionable, then publishes.",
  },
  {
    title: "Explore insights",
    description:
      "Students, lecturers, HODs, and admins each get dashboards, charts, and AI-generated narratives tailored to their view.",
  },
] as const;

function FeatureIcon({ name }: { name: (typeof FEATURES)[number]["icon"] }) {
  const common = "h-5 w-5";
  switch (name) {
    case "upload":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0 4 4m-4-4-4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
      );
    case "sparkles":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={common}>
          <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2Zm7 12 .9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14Z" />
        </svg>
      );
    case "alert":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a1 1 0 0 0 .86 1.5h18.64a1 1 0 0 0 .86-1.5L13.71 3.86a1 1 0 0 0-1.72 0Z" />
        </svg>
      );
    case "layers":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />
        </svg>
      );
    case "shield":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 4 6v6c0 5 3.4 8.7 8 9 4.6-.3 8-4 8-9V6l-8-3Zm-2 9 2 2 4-4" />
        </svg>
      );
    case "chart":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10m6 10V4m6 16v-7" />
        </svg>
      );
  }
}

export default async function Home() {
  const { userId } = await auth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-black/10 dark:border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {userId ? (
              <Link
                href="/dashboard"
                className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90"
              >
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="rounded-md border border-black/15 px-4 py-2 text-sm font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto flex max-w-4xl flex-col items-center gap-6 px-6 py-24 text-center">
          <span className="rounded-full border border-black/10 px-3 py-1 text-xs font-medium text-black/60 dark:border-white/15 dark:text-white/60">
            Built for Oduduwa University
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Results processing that&apos;s fast, accurate, and actually
            explains itself.
          </h1>
          <p className="max-w-2xl text-lg text-black/60 dark:text-white/60">
            Rezultal turns raw scores into published results, GPA histories,
            and AI-generated insights — with validation, audit trails, and
            role-based access built in from day one.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {userId ? (
              <Link
                href="/dashboard"
                className="rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background hover:opacity-90"
              >
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-up"
                  className="rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background hover:opacity-90"
                >
                  Create an account
                </Link>
                <Link
                  href="/sign-in"
                  className="rounded-md border border-black/15 px-6 py-3 text-sm font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Features */}
        <section className="border-t border-black/10 bg-black/[0.02] px-6 py-20 dark:border-white/10 dark:bg-white/[0.02]">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight">
                Everything a results office needs
              </h2>
              <p className="mt-3 text-black/60 dark:text-white/60">
                From upload to publication to insight — one pipeline, fully
                validated and auditable at every step.
              </p>
            </div>
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="rounded-xl border border-black/10 bg-background p-6 dark:border-white/10"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand text-brand-foreground">
                    <FeatureIcon name={f.icon} />
                  </div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-black/60 dark:text-white/60">
                    {f.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="px-6 py-20">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight">
                How it works
              </h2>
              <p className="mt-3 text-black/60 dark:text-white/60">
                From sign-up to published results in four steps.
              </p>
            </div>
            <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="space-y-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
                    {i + 1}
                  </span>
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="text-sm text-black/60 dark:text-white/60">
                    {s.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-black/10 px-6 py-20 dark:border-white/10">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
            <h2 className="text-2xl font-semibold tracking-tight">
              Ready to see your results differently?
            </h2>
            <p className="text-black/60 dark:text-white/60">
              Sign in as a student, lecturer, HOD, or admin — or create an
              account to get started.
            </p>
            {!userId && (
              <div className="flex gap-3 pt-2">
                <Link
                  href="/sign-up"
                  className="rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background hover:opacity-90"
                >
                  Create an account
                </Link>
                <Link
                  href="/sign-in"
                  className="rounded-md border border-black/15 px-6 py-3 text-sm font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
                >
                  Sign in
                </Link>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-black/10 px-6 py-8 dark:border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Logo className="text-sm" />
          <p className="text-xs text-black/50 dark:text-white/50">
            &copy; {new Date().getFullYear()} Rezultal · Oduduwa University
          </p>
        </div>
      </footer>
    </div>
  );
}
