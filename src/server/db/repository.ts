import { desc, eq, sql } from "drizzle-orm";
import type { GameRepository } from "@/server/game/repository";
import type { Db } from "./client";
import { rateLimits, sessions, turns } from "./schema";

const UNIQUE_VIOLATION = "23505";

export function createDrizzleRepository(db: Db): GameRepository {
  return {
    async createSession({ openingScenario, ...session }) {
      await db.batch([
        db.insert(sessions).values(session),
        db
          .insert(turns)
          .values({ sessionId: session.id, round: 1, kind: "scenario", content: openingScenario }),
      ]);
    },

    async findSession(id) {
      const [row] = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
      return row ?? null;
    },

    async listTurns(sessionId) {
      return db
        .select({ round: turns.round, kind: turns.kind, content: turns.content })
        .from(turns)
        .where(eq(turns.sessionId, sessionId));
    },

    async listSessions(playerId) {
      return db
        .select()
        .from(sessions)
        .where(eq(sessions.playerId, playerId))
        .orderBy(desc(sessions.updatedAt));
    },

    async advanceRound({ sessionId, newTurns, currentRound, status }) {
      try {
        // neon-http runs a batch as one transaction: a duplicate turn rolls back everything.
        await db.batch([
          db.insert(turns).values(newTurns.map((turn) => ({ ...turn, sessionId }))),
          db
            .update(sessions)
            .set({ currentRound, status, updatedAt: new Date() })
            .where(eq(sessions.id, sessionId)),
        ]);
        return true;
      } catch (error) {
        if (isUniqueViolation(error)) return false;
        throw error;
      }
    },

    async deleteSession(id) {
      await db.delete(sessions).where(eq(sessions.id, id));
    },

    async incrementCounter(key) {
      const [row] = await db
        .insert(rateLimits)
        .values({ key, count: 1 })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: { count: sql`${rateLimits.count} + 1` },
        })
        .returning({ count: rateLimits.count });
      return row.count;
    },
  };
}

/** Drizzle may wrap the driver error, so look at the error and its cause. */
function isUniqueViolation(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && current.code === UNIQUE_VIOLATION) return true;
  }
  return false;
}
