import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sessionStatuses, turnKinds, type TurningPoint } from "@/lib/schemas";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id").notNull(),
    leaderName: text("leader_name").notNull(),
    turningPoint: jsonb("turning_point").$type<TurningPoint>().notNull(),
    status: text("status", { enum: sessionStatuses }).notNull().default("active"),
    currentRound: integer("current_round").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("sessions_player_idx").on(t.playerId, t.updatedAt),
    check("sessions_status_check", sql`${t.status} in ('active', 'completed')`),
    check("sessions_round_check", sql`${t.currentRound} between 1 and 4`),
  ],
);

export const turns = pgTable(
  "turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    kind: text("kind", { enum: turnKinds }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("turns_session_round_kind_unique").on(t.sessionId, t.round, t.kind),
    check("turns_kind_check", sql`${t.kind} in ('scenario', 'decision', 'outcome', 'epilogue')`),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
});
