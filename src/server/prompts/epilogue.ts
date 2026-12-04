import { z } from "zod";
import type { StructuredRequest } from "@/server/llm/types";
import { FACTUAL_TEMPERATURE, GAME_SYSTEM_PROMPT, prose, serializeStory } from "./shared";
import type { StoryContext } from "./shared";

export const epilogueOutputSchema = z.object({
  outcome: prose(50, 260),
  whatReallyHappened: prose(30, 200),
});
type EpilogueOutput = z.infer<typeof epilogueOutputSchema>;

/** `context.turns` must end with the player's final decision. */
export function buildEpiloguePrompt(context: StoryContext): StructuredRequest<EpilogueOutput> {
  return {
    system: GAME_SYSTEM_PROMPT,
    temperature: FACTUAL_TEMPERATURE,
    schema: epilogueOutputSchema,
    prompt: `${serializeStory(context)}

The player has made their final decision. Write the epilogue.
- "outcome": 100-160 words. First the direct result of the final decision, then where the player's whole path leads the company a few years later. Give an honest verdict on their strategy.
- "whatReallyHappened": 60-120 words comparing the player's path with what ${context.leaderName} actually did at this turning point and how it turned out, based only on widely documented facts. Point out where the player's choices matched or differed. No invented quotes.`,
  };
}
