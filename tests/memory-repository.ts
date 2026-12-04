import type {
  GameRepository,
  NewSession,
  RoundAdvance,
  SessionRecord,
  TurnRecord,
} from "@/server/game/repository";

/** In-memory GameRepository for tests; mirrors the unique (session, round, kind) constraint. */
export class MemoryRepository implements GameRepository {
  readonly sessions = new Map<string, SessionRecord>();
  readonly turns = new Map<string, TurnRecord[]>();
  readonly counters = new Map<string, number>();

  async createSession({ openingScenario, ...session }: NewSession) {
    this.sessions.set(session.id, {
      ...session,
      status: "active",
      currentRound: 1,
      updatedAt: new Date(),
    });
    this.turns.set(session.id, [{ round: 1, kind: "scenario", content: openingScenario }]);
  }

  async findSession(id: string) {
    return this.sessions.get(id) ?? null;
  }

  async listTurns(sessionId: string) {
    return [...(this.turns.get(sessionId) ?? [])];
  }

  async listSessions(playerId: string) {
    return [...this.sessions.values()].filter((s) => s.playerId === playerId);
  }

  async advanceRound({ sessionId, newTurns, currentRound, status }: RoundAdvance) {
    const existing = this.turns.get(sessionId) ?? [];
    const clash = newTurns.some((n) =>
      existing.some((t) => t.round === n.round && t.kind === n.kind),
    );
    if (clash) return false;
    this.turns.set(sessionId, [...existing, ...newTurns]);
    const session = this.sessions.get(sessionId);
    if (session)
      this.sessions.set(sessionId, { ...session, currentRound, status, updatedAt: new Date() });
    return true;
  }

  async deleteSession(id: string) {
    this.sessions.delete(id);
    this.turns.delete(id);
  }

  async incrementCounter(key: string) {
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return next;
  }
}
