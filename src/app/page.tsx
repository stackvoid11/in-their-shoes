import { NewGame } from "@/components/NewGame";
import { SessionList } from "@/components/SessionList";
import { getGameService } from "@/server/container";
import { readPlayerId } from "@/server/http";

export default async function HomePage() {
  const playerId = await readPlayerId();
  const sessions = playerId ? await getGameService().listSessions(playerId) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">What would you have done?</h1>
        <p className="mt-1 text-stone-600">
          Step into a famous leader&rsquo;s shoes at a real turning point, make four decisions, and
          see how your path compares with what really happened.
        </p>
      </div>
      <NewGame />
      <SessionList sessions={sessions} />
    </div>
  );
}
