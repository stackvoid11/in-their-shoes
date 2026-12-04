import { z } from "zod";

export const TOTAL_ROUNDS = 4;
export const LEADER_NAME_MAX = 80;
export const DECISION_MAX = 1000;

export const EXAMPLE_LEADERS = ["Steve Jobs", "Indra Nooyi", "Jeff Bezos", "Satya Nadella"];

export const turningPointSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(600),
  year: z.number().int().min(1800).max(2100),
});
export type TurningPoint = z.infer<typeof turningPointSchema>;

const leaderNameSchema = z.string().trim().min(2).max(LEADER_NAME_MAX);

export const suggestTurningPointsInput = z.object({ leaderName: leaderNameSchema });

export const createSessionInput = z.object({
  leaderName: leaderNameSchema,
  turningPoint: turningPointSchema,
});
export type CreateSessionInput = z.infer<typeof createSessionInput>;

export const submitDecisionInput = z.object({
  round: z.number().int().min(1).max(TOTAL_ROUNDS),
  decision: z.string().trim().min(3).max(DECISION_MAX),
});
export type SubmitDecisionInput = z.infer<typeof submitDecisionInput>;

export const sessionStatuses = ["active", "completed"] as const;
export type SessionStatus = (typeof sessionStatuses)[number];

export const turnKinds = ["scenario", "decision", "outcome", "epilogue"] as const;
export type TurnKind = (typeof turnKinds)[number];

export interface StoryTurn {
  round: number;
  kind: Exclude<TurnKind, "epilogue">;
  content: string;
}

export interface Epilogue {
  outcome: string;
  whatReallyHappened: string;
}

export interface SessionSummary {
  id: string;
  leaderName: string;
  turningPoint: TurningPoint;
  status: SessionStatus;
  currentRound: number;
  updatedAt: string;
}

export interface SessionDetail extends SessionSummary {
  turns: StoryTurn[];
  epilogue: Epilogue | null;
}

export type TurningPointsResult =
  { recognized: true; leaderName: string; turningPoints: TurningPoint[] } | { recognized: false };

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "LLM_FAILED"
  | "LLM_TIMEOUT"
  | "INTERNAL";

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; retryable: boolean };
}
