import { NextResponse } from "next/server";
import { submitDecisionInput } from "@/lib/schemas";
import { getGameService } from "@/server/container";
import { requirePlayerId, handle, parseBody } from "@/server/http";

// Worst case: 2 LLM attempts x 25 s + a few DB queries ≈ 52 s; Vercel Hobby allows up to 300 s.
export const maxDuration = 60;

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const playerId = await requirePlayerId();
    const id = (await params).id;
    const input = await parseBody(request, submitDecisionInput);
    return NextResponse.json(await getGameService().submitDecision(playerId, id, input));
  });
}
