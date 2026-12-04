import { GameError } from "./errors";
import type { GameRepository } from "./repository";

export interface AiLimits {
  perPlayerHourly: number;
  globalDaily: number;
}

/**
 * Counts one AI call against a per-player hourly window and a global daily window.
 * The global cap matters because clearing the cookie resets the per-player counter.
 */
export async function consumeAiQuota(
  repo: GameRepository,
  limits: AiLimits,
  playerId: string,
  now: Date,
): Promise<void> {
  const hour = now.toISOString().slice(0, 13);
  const day = now.toISOString().slice(0, 10);

  const globalCount = await repo.incrementCounter(`global:${day}`);
  if (globalCount > limits.globalDaily) {
    throw new GameError(
      "RATE_LIMITED",
      "The demo has reached its daily AI limit. Please come back tomorrow.",
    );
  }
  const playerCount = await repo.incrementCounter(`player:${playerId}:${hour}`);
  if (playerCount > limits.perPlayerHourly) {
    throw new GameError(
      "RATE_LIMITED",
      "You are playing fast! Please wait a bit before the next move.",
    );
  }
}
