import { notFound } from "next/navigation";
import { PlayView } from "@/components/PlayView";
import { getGameService } from "@/server/container";
import { GameError } from "@/server/game/errors";
import { readPlayerId } from "@/server/http";

export default async function PlayPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, playerId] = await Promise.all([params, readPlayerId()]);
  if (!playerId) notFound();

  const session = await getGameService()
    .getSession(playerId, id)
    .catch((error: unknown) => {
      if (error instanceof GameError && error.code === "NOT_FOUND") return null;
      throw error;
    });
  if (!session) notFound();

  // key: a fresh server render (e.g. after navigation) resets the client state.
  return <PlayView key={session.updatedAt} initialSession={session} />;
}
