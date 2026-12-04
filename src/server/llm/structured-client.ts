import { z } from "zod";
import { LlmError, type LlmClient, type LlmProvider, type StructuredRequest } from "./types";

const RETRYABLE: ReadonlySet<LlmError["kind"]> = new Set(["invalid_output", "transient"]);

interface Options {
  timeoutMs: number;
  maxAttempts?: number;
}

/**
 * Wraps a provider with the parts every provider shares: JSON-schema conversion,
 * timeout, Zod validation, and a single retry on invalid output or transient errors.
 */
export function createStructuredClient(provider: LlmProvider, options: Options): LlmClient {
  const maxAttempts = options.maxAttempts ?? 2;

  return {
    async generate<T>(request: StructuredRequest<T>): Promise<T> {
      const jsonSchema = z.toJSONSchema(request.schema);
      delete jsonSchema.$schema;
      let lastError: LlmError | undefined;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const text = await provider.complete({
            system: request.system,
            prompt: request.prompt,
            jsonSchema,
            temperature: request.temperature,
            signal: AbortSignal.timeout(options.timeoutMs),
          });
          return parseOutput(text, request.schema);
        } catch (error) {
          lastError = toLlmError(error);
          if (!RETRYABLE.has(lastError.kind)) throw lastError;
        }
      }
      throw lastError ?? new LlmError("fatal", "LLM call failed");
    },
  };
}

function parseOutput<T>(text: string, schema: z.ZodType<T>): T {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new LlmError("invalid_output", "Model returned text that is not JSON");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new LlmError("invalid_output", `Model output failed validation: ${result.error.message}`);
  }
  return result.data;
}

function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return new LlmError("timeout", "The model took too long to answer");
  }
  if (error instanceof TypeError) {
    return new LlmError("transient", `Network error: ${error.message}`);
  }
  return new LlmError("fatal", error instanceof Error ? error.message : "Unknown LLM error");
}
