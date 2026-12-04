import { z } from "zod";
import { TOTAL_ROUNDS } from "@/lib/schemas";
import type { StructuredRequest } from "@/server/llm/types";
import { SCENARIO_RULES, scenarioSchema } from "./opening-scenario";
import { GAME_SYSTEM_PROMPT, prose, serializeStory, STORY_TEMPERATURE } from "./shared";
import type { StoryContext } from "./shared";

export const nextTurnOutputSchema = z.object({
  outcome: prose(30, 220),
  nextScenario: scenarioSchema,
});
type NextTurnOutput = z.infer<typeof nextTurnOutputSchema>;

/** `context.turns` must end with the player's decision for `round`. */
export function buildNextTurnPrompt(
  context: StoryContext,
  round: number,
): StructuredRequest<NextTurnOutput> {
  return {
    system: GAME_SYSTEM_PROMPT,
    temperature: STORY_TEMPERATURE,
    schema: nextTurnOutputSchema,
    prompt: `${serializeStory(context)}

The player has just made the decision for round ${round} of ${TOTAL_ROUNDS} (the last <player_decision> above).
- "outcome": 60-120 words on what happens as a direct result of that decision: market, team, investors, competitors. Be honest: weak, vague or reckless decisions have real costs.
- "nextScenario": round ${round + 1} of ${TOTAL_ROUNDS}. Some time has passed; a new complication arises from what happened. ${SCENARIO_RULES}
Keep names, numbers and facts consistent with the story so far.`,
  };
}
