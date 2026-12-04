import { NextResponse } from "next/server";
import { createSessionInput } from "@/lib/schemas";
import { getGameService } from "@/server/container";
import { ensurePlayerId, handle, parseBody, readPlayerId } from "@/server/http";

// Worst case: 2 LLM attempts x 25 s + a few DB queries ≈ 52 s; Vercel Hobby allows up to 300 s.
export const maxDuration = 60;

export function GET() {
  return handle(async () => {
    const playerId = await readPlayerId();
    return NextResponse.json(playerId ? await getGameService().listSessions(playerId) : []);
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const playerId = await ensurePlayerId();
    const input = await parseBody(request, createSessionInput);
    const session = await getGameService().startSession(playerId, input);
    return NextResponse.json(session, { status: 201 });
  });
}
