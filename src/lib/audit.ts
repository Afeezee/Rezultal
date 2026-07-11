import "server-only";
import type { Db } from "@/db";
import { auditLog } from "@/db/schema";

/**
 * Record an entry in the generic admin audit trail. Best-effort: failures are
 * logged to the server console but never thrown, so a logging problem can't
 * block the action being audited.
 */
export async function logAudit(
  db: Db,
  entry: {
    actorClerkUserId: string;
    action: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await db.insert(auditLog).values({
      actorClerkUserId: entry.actorClerkUserId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: entry.metadata,
    });
  } catch (err) {
    console.error("logAudit failed:", err);
  }
}
