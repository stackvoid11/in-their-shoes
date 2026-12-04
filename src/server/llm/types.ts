import type { z } from "zod";

export interface StructuredRequest<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  temperature: number;
}

export interface LlmClient {
  generate<T>(request: StructuredRequest<T>): Promise<T>;
}

/** What a provider must do: send one request and return the raw JSON text. */
export interface RawCompletionRequest {
  system: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  temperature: number;
  signal: AbortSignal;
}

export interface LlmProvider {
  complete(request: RawCompletionRequest): Promise<string>;
}

type LlmErrorKind = "invalid_output" | "transient" | "timeout" | "rate_limited" | "fatal";

export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export function errorKindForStatus(status: number): LlmErrorKind {
  if (status === 429) return "rate_limited";
  if (status === 408 || status >= 500) return "transient";
  return "fatal";
}
