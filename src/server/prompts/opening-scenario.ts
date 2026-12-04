import { z } from "zod";
import { TOTAL_ROUNDS } from "@/lib/schemas";
import type { StructuredRequest } from "@/server/llm/types";
import { describeSetting, GAME_SYSTEM_PROMPT, prose, STORY_TEMPERATURE } from "./shared";
import type { StoryContext } from "./shared";

export const SCENARIO_RULES = `120-180 words, second person, present tense. Make it concrete: numbers, people involved (by role), pressure and stakes. End at a clear decision point with an open question to the player; do not list options.`;

export const scenarioSchema = prose(60, 260);

export const openingScenarioOutputSchema = z.object({ scenario: scenarioSchema });
type OpeningScenarioOutput = z.infer<typeof openingScenarioOutputSchema>;

export function buildOpeningScenarioPrompt(
  context: Omit<StoryContext, "turns">,
): StructuredRequest<OpeningScenarioOutput> {
  return {
    system: GAME_SYSTEM_PROMPT,
    temperature: STORY_TEMPERATURE,
    schema: openingScenarioOutputSchema,
    prompt: `${describeSetting({ ...context, turns: [] })}

Write the opening scenario of round 1 of ${TOTAL_ROUNDS}. The player is ${context.leaderName} at the moment this turning point begins, before the real decision was made.
"scenario": ${SCENARIO_RULES}`,
  };
}
