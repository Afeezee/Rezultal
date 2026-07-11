import { timestamp, uuid } from "drizzle-orm/pg-core";

/** Standard primary key: server-generated UUID. */
export const pk = () => uuid("id").defaultRandom().primaryKey();

/** created_at timestamp (tz-aware), defaults to now(). */
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/** Academic session string, e.g. "2023/2024". */
