import { ApiError, GoogleGenAI } from "@google/genai";
import { errorKindForStatus, LlmError, type LlmProvider } from "./types";

export function createGeminiProvider(apiKey: string, model: string): LlmProvider {
  const ai = new GoogleGenAI({ apiKey });

  return {
    async complete({ system, prompt, jsonSchema, temperature, signal }) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: system,
            temperature,
            responseMimeType: "application/json",
            responseJsonSchema: jsonSchema,
            abortSignal: signal,
          },
        });
        const text = response.text;
        if (!text) throw new LlmError("invalid_output", "Gemini returned an empty response");
        return text;
      } catch (error) {
        if (error instanceof ApiError) {
          throw new LlmError(errorKindForStatus(error.status), `Gemini error ${error.status}`);
        }
        throw error;
      }
    },
  };
}
