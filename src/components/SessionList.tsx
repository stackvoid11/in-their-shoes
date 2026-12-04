"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api-client";
import { TOTAL_ROUNDS, type SessionSummary } from "@/lib/schemas";
import { Button, buttonClass, Card, ErrorNotice } from "./ui";

export function SessionList({ sessions }: { sessions: SessionSummary[] }) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(session: SessionSummary) {
    if (!window.confirm(`Delete your ${session.leaderName} story? This cannot be undone.`)) return;
    setDeletingId(session.id);
    setError(null);
    try {
      await api.deleteSession(session.id);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Your stories</h2>
      {error && (
        <div className="mt-3">
          <ErrorNotice message={error} />
        </div>
      )}
      {sessions.length === 0 ? (
        <p className="mt-2 text-sm text-stone-600">
          No stories yet. Start one above; every move is saved automatically so you can come back
          any time on this browser.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-stone-100">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium">{session.leaderName}</p>
                <p className="truncate text-sm text-stone-600">{session.turningPoint.title}</p>
                <p className="mt-1 text-xs text-stone-500">
                  <StatusBadge session={session} /> · updated{" "}
                  <time dateTime={session.updatedAt} suppressHydrationWarning>
                    {new Date(session.updatedAt).toLocaleString()}
                  </time>
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/play/${session.id}`} className={buttonClass()}>
                  {session.status === "active" ? "Resume" : "View"}
                </Link>
                <Button
                  variant="danger"
                  onClick={() => remove(session)}
                  disabled={deletingId === session.id}
                >
                  {deletingId === session.id ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StatusBadge({ session }: { session: SessionSummary }) {
  return session.status === "completed" ? (
    <span className="font-medium text-emerald-700">Completed</span>
  ) : (
    <span className="font-medium text-stone-700">
      Round {session.currentRound}/{TOTAL_ROUNDS}
    </span>
  );
}
