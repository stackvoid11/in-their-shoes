import { createDb } from "./db/client";
import { createDrizzleRepository } from "./db/repository";
import { readServerEnv, type ServerEnv } from "./env";
import { createGameService, type GameService } from "./game/service";
import { createGeminiProvider } from "./llm/gemini";
import { createGroqProvider } from "./llm/groq";
import { createStructuredClient } from "./llm/structured-client";

/** Per attempt; two attempts still fit inside the 60 s function limit. */
const LLM_TIMEOUT_MS = 25_000;

export function buildGameService(env: ServerEnv): GameService {
  const provider =
    env.LLM_PROVIDER === "groq"
      ? createGroqProvider(env.LLM_API_KEY, env.LLM_MODEL)
      : createGeminiProvider(env.LLM_API_KEY, env.LLM_MODEL);

  return createGameService({
    llm: createStructuredClient(provider, { timeoutMs: LLM_TIMEOUT_MS }),
    repo: createDrizzleRepository(createDb(env.DATABASE_URL)),
    limits: {
      perPlayerHourly: env.AI_HOURLY_LIMIT_PER_PLAYER,
      globalDaily: env.AI_DAILY_LIMIT_GLOBAL,
    },
  });
}

let instance: GameService | undefined;

/** Built lazily so `next build` does not need runtime secrets. */
export function getGameService(): GameService {
  instance ??= buildGameService(readServerEnv());
  return instance;
}
