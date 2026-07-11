import { pgTable, text } from "drizzle-orm/pg-core";
import { createdAt, pk } from "./_shared";
import {
  notificationChannelEnum,
  notificationStatusEnum,
  notificationTypeEnum,
} from "./enums";
import { adminWritePolicies, isAdmin, selectPolicy } from "./rls";

// One row per notification attempt (send or failure), for auditability.
// recipient_id is a Clerk user id (student or guardian record) — kept as text
// rather than an FK because guardians are not app users. Written by the service
// (owner client); only admins can read the log via RLS.
export const notificationsLog = pgTable(
  "notifications_log",
  {
    id: pk(),
    recipientId: text("recipient_id").notNull(),
    type: notificationTypeEnum("type").notNull(),
    channel: notificationChannelEnum("channel").notNull().default("email"),
    status: notificationStatusEnum("status").notNull().default("queued"),
    sentAt: createdAt(),
  },
  () => [
    selectPolicy("notifications_log_admin_select", isAdmin),
    ...adminWritePolicies("notifications_log"),
  ],
);
