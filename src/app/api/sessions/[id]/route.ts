import { NextResponse } from "next/server";
import { getGameService } from "@/server/container";
import { requirePlayerId, handle } from "@/server/http";

interface Context {
  params: Promise<{ id: string }>;
}

export function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const playerId = await requirePlayerId();
    const id = (await params).id;
    return NextResponse.json(await getGameService().getSession(playerId, id));
  });
}

export function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    const playerId = await requirePlayerId();
    const id = (await params).id;
    await getGameService().deleteSession(playerId, id);
    return new Response(null, { status: 204 });
  });
}
