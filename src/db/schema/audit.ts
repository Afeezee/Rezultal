import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { pk } from "./_shared";
import { adminWritePolicies, isAdmin, selectPolicy } from "./rls";

/**
 * Generic, append-only audit trail for admin/account actions (role changes,
 * staff approvals, account linking, etc). Distinct from `score_audit_log`,
 * which is specifically for corrections to published scores.
 *
 * Written by the owner client (server actions/scripts) — not by end users —
 * so there's no INSERT policy for the `authenticated` role. Only admins may
 * read it.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: pk(),
    // Clerk user id of whoever performed the action (or "system" for
    // scripts/automated flows).
    actorClerkUserId: text("actor_clerk_user_id").notNull(),
    // e.g. "role.approved", "role.changed", "role.rejected", "account.linked"
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  () => [
    selectPolicy("audit_log_admin_select", isAdmin),
    ...adminWritePolicies("audit_log"),
  ],
);
