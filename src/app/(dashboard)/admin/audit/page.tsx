import { desc } from "drizzle-orm";
import { requireRole } from "@/lib/roles";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

function formatMetadata(metadata: Record<string, unknown> | null): string {
  if (!metadata || Object.keys(metadata).length === 0) return "—";
  return Object.entries(metadata)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(", ");
}

export default async function AdminAuditPage() {
  await requireRole("admin");

  const entries = await db.query.auditLog.findMany({
    orderBy: [desc(auditLog.createdAt)],
    limit: 200,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="text-black/60 dark:text-white/60">
          Every role change, staff approval, and account link — who did what,
          and when. Most recent 200 entries.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
        <table className="w-full text-xs">
          <thead className="bg-black/5 text-left dark:bg-white/5">
            <tr>
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Target</th>
              <th className="px-3 py-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t border-black/5 dark:border-white/10">
                <td className="whitespace-nowrap px-3 py-2 text-black/60 dark:text-white/60">
                  {e.createdAt.toLocaleString()}
                </td>
                <td className="px-3 py-2 font-mono">{e.actorClerkUserId}</td>
                <td className="px-3 py-2 font-medium">{e.action}</td>
                <td className="px-3 py-2 font-mono">
                  {e.targetType ? `${e.targetType}:${e.targetId}` : "—"}
                </td>
                <td className="px-3 py-2 text-black/60 dark:text-white/60">
                  {formatMetadata(e.metadata)}
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-black/40 dark:text-white/40">
                  No audit entries yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
