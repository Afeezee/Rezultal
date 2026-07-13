import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { colleges } from "@/db/schema";
import { currentOfficerCollege } from "@/lib/auth/context";
import { WorkbookImport } from "./WorkbookImport";

export default async function WorkbookImportPage() {
  await requireRole("admin");

  const officerCollege = await currentOfficerCollege();
  const all = await db.select().from(colleges).orderBy(colleges.code);
  // College officers may only import for their own college.
  const available = officerCollege ? all.filter((c) => c.id === officerCollege) : all;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Workbook import</h1>
        <p className="text-black/60 dark:text-white/60">
          Phase 1: upload a college&apos;s semester workbook. Rezultal parses
          every sheet, flags any problem rows for you to review, then creates
          students, cohorts, and enrolments in bulk. Re-uploading is safe — it
          never disturbs already-imported data.
        </p>
      </div>

      {available.length === 0 ? (
        <p className="text-sm text-black/40 dark:text-white/40">
          No colleges configured yet. Run <code>npm run db:seed-config</code>.
        </p>
      ) : (
        <WorkbookImport colleges={available} />
      )}
    </div>
  );
}
