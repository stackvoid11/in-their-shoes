import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  TOTAL_ROUNDS,
  type CreateSessionInput,
  type Epilogue,
  type SessionDetail,
  type SessionSummary,
  type StoryTurn,
  type SubmitDecisionInput,
  type TurningPointsResult,
} from "@/lib/schemas";
import type { LlmClient } from "@/server/llm/types";
import { buildEpiloguePrompt } from "@/server/prompts/epilogue";
import { buildNextTurnPrompt } from "@/server/prompts/next-turn";
import { buildOpeningScenarioPrompt } from "@/server/prompts/opening-scenario";
import type { StoryContext } from "@/server/prompts/shared";
import { buildTurningPointsPrompt } from "@/server/prompts/turning-points";
import { GameError, sessionNotFound } from "./errors";
import { consumeAiQuota, type AiLimits } from "./rate-limit";
import type { GameRepository, SessionRecord, TurnRecord } from "./repository";

interface GameServiceDeps {
  llm: LlmClient;
  repo: GameRepository;
  limits: AiLimits;
}

const KIND_ORDER: Record<TurnRecord["kind"], number> = {
  scenario: 0,
  decision: 1,
  outcome: 2,
  epilogue: 3,
};

const storedEpilogueSchema = z.object({ outcome: z.string(), whatReallyHappened: z.string() });

export type GameService = ReturnType<typeof createGameService>;

export function createGameService({ llm, repo, limits }: GameServiceDeps) {
  const spendAiCall = (playerId: string) => consumeAiQuota(repo, limits, playerId, new Date());

  async function loadOwnedSession(playerId: string, sessionId: string) {
    if (!z.uuid().safeParse(sessionId).success) throw sessionNotFound();
    const session = await repo.findSession(sessionId);
    // Someone else's session looks exactly like a missing one, so ids cannot be probed.
    if (!session || session.playerId !== playerId) throw sessionNotFound();
    const turns = await repo.listTurns(sessionId);
    return { session, turns };
  }

  async function getSession(playerId: string, sessionId: string): Promise<SessionDetail> {
    const { session, turns } = await loadOwnedSession(playerId, sessionId);
    return toDetail(session, turns);
  }

  return {
    getSession,

    async listSessions(playerId: string): Promise<SessionSummary[]> {
      const sessions = await repo.listSessions(playerId);
      return sessions.map(toSummary);
    },

    async deleteSession(playerId: string, sessionId: string): Promise<void> {
      await loadOwnedSession(playerId, sessionId);
      await repo.deleteSession(sessionId);
    },

    async suggestTurningPoints(playerId: string, leaderName: string): Promise<TurningPointsResult> {
      await spendAiCall(playerId);
      const result = await llm.generate(buildTurningPointsPrompt(leaderName));
      if (!result.recognized) return { recognized: false };
      return {
        recognized: true,
        leaderName: result.leaderName,
        turningPoints: result.turningPoints,
      };
    },

    async startSession(playerId: string, input: CreateSessionInput): Promise<SessionDetail> {
      await spendAiCall(playerId);
      const { scenario } = await llm.generate(buildOpeningScenarioPrompt(input));
      const id = randomUUID();
      await repo.createSession({ id, playerId, ...input, openingScenario: scenario });
      return getSession(playerId, id);
    },

    async submitDecision(
      playerId: string,
      sessionId: string,
      { round, decision }: SubmitDecisionInput,
    ): Promise<SessionDetail> {
      const { session, turns } = await loadOwnedSession(playerId, sessionId);
      if (session.status === "completed") {
        throw new GameError("CONFLICT", "This session is finished and can no longer be changed.");
      }
      if (round !== session.currentRound) {
        throw new GameError(
          "CONFLICT",
          "This session has moved on. Reload to see the latest round.",
        );
      }

      await spendAiCall(playerId);
      const decisionTurn = { round, kind: "decision" as const, content: decision };
      const story: StoryContext = {
        leaderName: session.leaderName,
        turningPoint: session.turningPoint,
        turns: [...toStoryTurns(turns), decisionTurn],
      };
      const advance =
        round === TOTAL_ROUNDS
          ? await finishGame(story, decisionTurn)
          : await playNextRound(story, decisionTurn);

      const saved = await repo.advanceRound({ sessionId, ...advance });
      if (!saved) {
        throw new GameError("CONFLICT", "This round was already played. Reload to continue.");
      }
      return getSession(playerId, sessionId);
    },
  };

  async function playNextRound(story: StoryContext, decisionTurn: TurnRecord) {
    const round = decisionTurn.round;
    const { outcome, nextScenario } = await llm.generate(buildNextTurnPrompt(story, round));
    return {
      newTurns: [
        decisionTurn,
        { round, kind: "outcome" as const, content: outcome },
        { round: round + 1, kind: "scenario" as const, content: nextScenario },
      ],
      currentRound: round + 1,
      status: "active" as const,
    };
  }

  async function finishGame(story: StoryContext, decisionTurn: TurnRecord) {
    const epilogue: Epilogue = await llm.generate(buildEpiloguePrompt(story));
    return {
      newTurns: [
        decisionTurn,
        { round: decisionTurn.round, kind: "epilogue" as const, content: JSON.stringify(epilogue) },
      ],
      currentRound: decisionTurn.round,
      status: "completed" as const,
    };
  }
}

function toSummary(session: SessionRecord): SessionSummary {
  return {
    id: session.id,
    leaderName: session.leaderName,
    turningPoint: session.turningPoint,
    status: session.status,
    currentRound: session.currentRound,
    updatedAt: session.updatedAt.toISOString(),
  };
}

function toStoryTurns(turns: TurnRecord[]): StoryTurn[] {
  return turns
    .filter((turn): turn is StoryTurn => turn.kind !== "epilogue")
    .sort((a, b) => a.round - b.round || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

function toDetail(session: SessionRecord, turns: TurnRecord[]): SessionDetail {
  const epilogueTurn = turns.find((turn) => turn.kind === "epilogue");
  return {
    ...toSummary(session),
    turns: toStoryTurns(turns),
    epilogue: epilogueTurn ? storedEpilogueSchema.parse(JSON.parse(epilogueTurn.content)) : null,
  };
}
