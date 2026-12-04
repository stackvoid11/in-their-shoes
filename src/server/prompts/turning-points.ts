import { z } from "zod";
import { turningPointSchema } from "@/lib/schemas";
import type { StructuredRequest } from "@/server/llm/types";
import { FACTUAL_TEMPERATURE } from "./shared";

export const turningPointsOutputSchema = z
  .object({
    recognized: z.boolean(),
    leaderName: z.string().trim().max(120),
    turningPoints: z.array(turningPointSchema).max(3),
  })
  .refine((r) => !r.recognized || (r.turningPoints.length >= 2 && r.leaderName.length > 0), {
    message: "A recognized leader needs a name and 2-3 turning points",
  });
type TurningPointsOutput = z.infer<typeof turningPointsOutputSchema>;

const SYSTEM = `You are a careful business historian. You only state facts that are widely documented in reputable sources.
Reply only with JSON that matches the requested schema.`;

export function buildTurningPointsPrompt(
  leaderName: string,
): StructuredRequest<TurningPointsOutput> {
  return {
    system: SYSTEM,
    temperature: FACTUAL_TEMPERATURE,
    schema: turningPointsOutputSchema,
    prompt: `The user typed this name: ${JSON.stringify(leaderName)}

Decide whether it clearly refers to a real, well-known business leader (founder, CEO, executive or investor) whose career is widely documented.
- If it does not, or you are not confident, return {"recognized": false, "leaderName": "", "turningPoints": []}. Do not guess.
- If it does, set "leaderName" to their full, correctly spelled name and return 2 or 3 real turning points in their career.

Each turning point must be a real, widely documented event with a hard business decision at its heart:
- "title": short headline, at most 10 words.
- "summary": 1-2 sentences of neutral context on the situation they faced, without revealing what they decided.
- "year": the approximate year as a number.

Prefer different eras of their career, in chronological order.`,
  };
}
