import { z } from "zod";
import { errorKindForStatus, LlmError, type LlmProvider } from "./types";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const chatResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

/** Groq's OpenAI-compatible API, called with fetch so no extra SDK is needed. */
export function createGroqProvider(apiKey: string, model: string): LlmProvider {
  return {
    async complete({ system, prompt, jsonSchema, temperature, signal }) {
      const response = await fetch(GROQ_URL, {
        method: "POST",
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          response_format: {
            type: "json_schema",
            // Best-effort mode: strict mode may reject keywords such as maxLength; Zod validates anyway.
            json_schema: { name: "result", strict: false, schema: jsonSchema },
          },
        }),
      });
      if (!response.ok) {
        throw new LlmError(errorKindForStatus(response.status), `Groq error ${response.status}`);
      }
      const parsed = chatResponseSchema.safeParse(await response.json());
      const content = parsed.success ? parsed.data.choices[0].message.content : null;
      if (!content) throw new LlmError("invalid_output", "Groq returned an empty response");
      return content;
    },
  };
}
