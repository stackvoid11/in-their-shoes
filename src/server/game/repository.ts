import type { SessionStatus, TurningPoint, TurnKind } from "@/lib/schemas";

export interface SessionRecord {
  id: string;
  playerId: string;
  leaderName: string;
  turningPoint: TurningPoint;
  status: SessionStatus;
  currentRound: number;
  updatedAt: Date;
}

export interface TurnRecord {
  round: number;
  kind: TurnKind;
  content: string;
}

export interface NewSession {
  id: string;
  playerId: string;
  leaderName: string;
  turningPoint: TurningPoint;
  openingScenario: string;
}

export interface RoundAdvance {
  sessionId: string;
  newTurns: TurnRecord[];
  currentRound: number;
  status: SessionStatus;
}

/** Storage the game service needs. Implemented with Drizzle in production and in memory in tests. */
export interface GameRepository {
  /** Inserts the session and its first scenario atomically. */
  createSession(session: NewSession): Promise<void>;
  findSession(id: string): Promise<SessionRecord | null>;
  listTurns(sessionId: string): Promise<TurnRecord[]>;
  listSessions(playerId: string): Promise<SessionRecord[]>;
  /**
   * Inserts the new turns and updates the session atomically.
   * Returns false when a turn already exists (a concurrent submit won the race).
   */
  advanceRound(advance: RoundAdvance): Promise<boolean>;
  deleteSession(id: string): Promise<void>;
  incrementCounter(key: string): Promise<number>;
}
