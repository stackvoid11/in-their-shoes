/**
 * Plays one full session against the real LLM and database from .env.local and prints
 * the transcript. Usage: npm run smoke -- "Leader Name"
 */
import { randomUUID } from "node:crypto";
import { TOTAL_ROUNDS } from "../src/lib/schemas";
import { buildGameService } from "../src/server/container";
import { readServerEnv } from "../src/server/env";

const DECISIONS = [
  "Focus the company on its two strongest products and cut everything else, even if revenue dips this year.",
  "Bring in a respected outside partner to share the risk, but keep full control of the product roadmap.",
  "Invest heavily in the team: hire the best engineers we can find and give them a clear, bold goal.",
  "Stay the course and communicate openly with investors about the long-term plan.",
];

async function main() {
  const leaderName = process.argv[2] ?? "Satya Nadella";
  const env = readServerEnv();
  const service = buildGameService(env);
  const playerId = randomUUID();
  console.log(`Provider: ${env.LLM_PROVIDER} / ${env.LLM_MODEL}\n`);

  const suggestion = await service.suggestTurningPoints(playerId, leaderName);
  if (!suggestion.recognized) {
    console.log(`"${leaderName}" was not recognized as a business leader.`);
    return;
  }
  console.log(`Turning points for ${suggestion.leaderName}:`);
  for (const point of suggestion.turningPoints) console.log(`  - ${point.year}: ${point.title}`);

  const [turningPoint] = suggestion.turningPoints;
  let session = await service.startSession(playerId, {
    leaderName: suggestion.leaderName,
    turningPoint,
  });
  console.log(`\nSession ${session.id}: "${turningPoint.title}"`);

  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const decision = DECISIONS[round - 1];
    session = await service.submitDecision(playerId, session.id, { round, decision });
  }

  for (const turn of session.turns) {
    console.log(`\n--- Round ${turn.round} · ${turn.kind} ---\n${turn.content}`);
  }
  console.log(`\n=== Epilogue ===\n${session.epilogue?.outcome}`);
  console.log(`\n=== What really happened ===\n${session.epilogue?.whatReallyHappened}`);
  console.log(`\nStatus: ${session.status}, round ${session.currentRound}/${TOTAL_ROUNDS}`);

  await service.deleteSession(playerId, session.id);
  console.log("Smoke session deleted. OK");
}

main().catch((error: unknown) => {
  console.error("Smoke test failed:", error);
  process.exit(1);
});
