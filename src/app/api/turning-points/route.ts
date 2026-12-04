import { NextResponse } from "next/server";
import { suggestTurningPointsInput } from "@/lib/schemas";
import { getGameService } from "@/server/container";
import { ensurePlayerId, handle, parseBody } from "@/server/http";

// Worst case: 2 LLM attempts x 25 s + a few DB queries ≈ 52 s; Vercel Hobby allows up to 300 s.
export const maxDuration = 60;

export function POST(request: Request) {
  return handle(async () => {
    const playerId = await ensurePlayerId();
    const { leaderName } = await parseBody(request, suggestTurningPointsInput);
    return NextResponse.json(await getGameService().suggestTurningPoints(playerId, leaderName));
  });
}
