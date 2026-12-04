import { beforeEach, describe, expect, it } from "vitest";
import { GameError } from "@/server/game/errors";
import { createGameService } from "@/server/game/service";
import { FakeProvider } from "@/server/llm/fake";
import { createStructuredClient } from "@/server/llm/structured-client";
import { LlmError, type RawCompletionRequest } from "@/server/llm/types";
import { turningPoint, validReplies } from "./fixtures";
import { MemoryRepository } from "./memory-repository";

const PLAYER = "11111111-1111-4111-8111-111111111111";
const OTHER_PLAYER = "22222222-2222-4222-8222-222222222222";

/** Picks a valid reply based on which fields the requested schema needs. */
function replyFor({ jsonSchema }: RawCompletionRequest): string {
  const required = (jsonSchema.required as string[] | undefined) ?? [];
  if (required.includes("turningPoints")) return validReplies.turningPoints;
  if (required.includes("nextScenario")) return validReplies.nextTurn;
  if (required.includes("whatReallyHappened")) return validReplies.epilogue;
  return validReplies.openingScenario;
}

function setup(
  script: Array<string | Error> = [],
  limits = { perPlayerHourly: 100, globalDaily: 100 },
) {
  const repo = new MemoryRepository();
  const provider = new FakeProvider(script, replyFor);
  const llm = createStructuredClient(provider, { timeoutMs: 1000 });
  const service = createGameService({ llm, repo, limits });
  return { repo, provider, service };
}

async function expectGameError(promise: Promise<unknown>, code: GameError["code"]) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(GameError);
  expect((error as GameError).code).toBe(code);
}

const newGame = { leaderName: "Steve Jobs", turningPoint };
const decide = (round: number) => ({ round, decision: `Decision for round ${round}` });

describe("game service", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("suggests turning points, or reports an unrecognized name", async () => {
    const result = await ctx.service.suggestTurningPoints(PLAYER, "Steve Jobs");
    expect(result).toMatchObject({ recognized: true, leaderName: "Steve Jobs" });

    const unknown = setup([validReplies.unrecognized]);
    await expect(unknown.service.suggestTurningPoints(PLAYER, "asdf")).resolves.toEqual({
      recognized: false,
    });
  });

  it("starts a session at round 1 with the opening scenario", async () => {
    const session = await ctx.service.startSession(PLAYER, newGame);
    expect(session).toMatchObject({ status: "active", currentRound: 1, epilogue: null });
    expect(session.turns).toEqual([{ round: 1, kind: "scenario", content: expect.any(String) }]);
  });

  it("advances one round per decision and completes with an epilogue after round 4", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);

    for (const round of [1, 2, 3]) {
      const session = await ctx.service.submitDecision(PLAYER, id, decide(round));
      expect(session).toMatchObject({ status: "active", currentRound: round + 1 });
    }
    const finished = await ctx.service.submitDecision(PLAYER, id, decide(4));

    expect(finished).toMatchObject({ status: "completed", currentRound: 4 });
    expect(finished.epilogue).toEqual(JSON.parse(validReplies.epilogue));
    expect(finished.turns.map((t) => `${t.round}:${t.kind}`)).toEqual([
      "1:scenario",
      "1:decision",
      "1:outcome",
      "2:scenario",
      "2:decision",
      "2:outcome",
      "3:scenario",
      "3:decision",
      "3:outcome",
      "4:scenario",
      "4:decision",
    ]);
  });

  it("sends the full story so far with each decision", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    await ctx.service.submitDecision(PLAYER, id, decide(1));
    await ctx.service.submitDecision(PLAYER, id, decide(2));
    const lastPrompt = ctx.provider.requests.at(-1)?.prompt ?? "";
    expect(lastPrompt).toContain("Decision for round 1");
    expect(lastPrompt).toContain("<player_decision>\nDecision for round 2\n</player_decision>");
  });

  it("rejects decisions on a completed session", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    for (const round of [1, 2, 3, 4]) await ctx.service.submitDecision(PLAYER, id, decide(round));
    await expectGameError(ctx.service.submitDecision(PLAYER, id, decide(4)), "CONFLICT");
  });

  it("rejects a decision for a round that is not the current one", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    await ctx.service.submitDecision(PLAYER, id, decide(1));
    await expectGameError(ctx.service.submitDecision(PLAYER, id, decide(1)), "CONFLICT");
  });

  it("treats another player's session as not found for every operation", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    await expectGameError(ctx.service.getSession(OTHER_PLAYER, id), "NOT_FOUND");
    await expectGameError(ctx.service.submitDecision(OTHER_PLAYER, id, decide(1)), "NOT_FOUND");
    await expectGameError(ctx.service.deleteSession(OTHER_PLAYER, id), "NOT_FOUND");
    expect(await ctx.service.listSessions(OTHER_PLAYER)).toEqual([]);
    expect(await ctx.service.listSessions(PLAYER)).toHaveLength(1);
  });

  it("writes nothing when the LLM fails, so the same decision can be retried", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    ctx.provider.script.push(new LlmError("fatal", "boom"));

    await expect(ctx.service.submitDecision(PLAYER, id, decide(1))).rejects.toBeInstanceOf(
      LlmError,
    );
    expect(await ctx.service.getSession(PLAYER, id)).toMatchObject({ currentRound: 1 });
    expect(ctx.repo.turns.get(id)).toHaveLength(1);

    const retried = await ctx.service.submitDecision(PLAYER, id, decide(1));
    expect(retried.currentRound).toBe(2);
  });

  it("treats a malformed session id as not found without querying storage", async () => {
    await expectGameError(ctx.service.getSession(PLAYER, "not-a-uuid"), "NOT_FOUND");
  });

  it("deletes a session", async () => {
    const { id } = await ctx.service.startSession(PLAYER, newGame);
    await ctx.service.deleteSession(PLAYER, id);
    await expectGameError(ctx.service.getSession(PLAYER, id), "NOT_FOUND");
  });

  it("stops AI calls over the per-player limit before calling the model", async () => {
    const limited = setup([], { perPlayerHourly: 2, globalDaily: 100 });
    await limited.service.suggestTurningPoints(PLAYER, "Steve Jobs");
    await limited.service.suggestTurningPoints(PLAYER, "Steve Jobs");
    await expectGameError(
      limited.service.suggestTurningPoints(PLAYER, "Steve Jobs"),
      "RATE_LIMITED",
    );
    expect(limited.provider.requests).toHaveLength(2);
  });

  it("applies the global daily limit across players", async () => {
    const limited = setup([], { perPlayerHourly: 100, globalDaily: 1 });
    await limited.service.suggestTurningPoints(PLAYER, "Steve Jobs");
    await expectGameError(
      limited.service.suggestTurningPoints(OTHER_PLAYER, "Steve Jobs"),
      "RATE_LIMITED",
    );
  });
});
