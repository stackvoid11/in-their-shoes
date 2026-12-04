import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { ApiErrorBody, ErrorCode } from "@/lib/schemas";
import { GameError, sessionNotFound } from "./game/errors";
import { LlmError } from "./llm/types";

const PLAYER_COOKIE = "player_id";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Returns the anonymous player id, or null for a first-time visitor. */
export async function readPlayerId(): Promise<string | null> {
  const value = (await cookies()).get(PLAYER_COOKIE)?.value;
  return value && z.uuid().safeParse(value).success ? value : null;
}

/** Returns the player id, creating the cookie on the first write request. */
export async function ensurePlayerId(): Promise<string> {
  const existing = await readPlayerId();
  if (existing) return existing;
  const playerId = randomUUID();
  (await cookies()).set(PLAYER_COOKIE, playerId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });
  return playerId;
}

/** For requests about an existing session: without a cookie there is nothing to find. */
export async function requirePlayerId(): Promise<string> {
  const playerId = await readPlayerId();
  if (!playerId) throw sessionNotFound();
  return playerId;
}

class ValidationError extends Error {}

export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => null);
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(result.error.issues[0]?.message ?? "Invalid request");
  }
  return result.data;
}

/** Runs a handler and turns known errors into typed JSON responses. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    return errorResponse(error);
  }
}

const GAME_STATUS: Record<GameError["code"], number> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
};

function errorResponse(error: unknown): Response {
  if (error instanceof ValidationError) return jsonError(400, "VALIDATION", error.message, false);
  if (error instanceof GameError) {
    return jsonError(GAME_STATUS[error.code], error.code, error.message, false);
  }
  if (error instanceof LlmError) return llmErrorResponse(error);
  console.error("Unhandled error", error);
  return jsonError(500, "INTERNAL", "Something went wrong on our side.", true);
}

function llmErrorResponse(error: LlmError): Response {
  console.error(`LLM error (${error.kind}): ${error.message}`);
  switch (error.kind) {
    case "timeout":
      return jsonError(
        504,
        "LLM_TIMEOUT",
        "The AI took too long to answer. Please try again.",
        true,
      );
    case "rate_limited":
      return jsonError(
        503,
        "LLM_FAILED",
        "The AI is busy right now (free-tier limit). Please try again in a minute.",
        true,
      );
    default:
      return jsonError(
        502,
        "LLM_FAILED",
        "The AI could not write this part. Please try again.",
        true,
      );
  }
}

function jsonError(status: number, code: ErrorCode, message: string, retryable: boolean) {
  return NextResponse.json<ApiErrorBody>({ error: { code, message, retryable } }, { status });
}
