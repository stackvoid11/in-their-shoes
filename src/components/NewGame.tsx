"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiClientError, errorMessage } from "@/lib/api-client";
import { EXAMPLE_LEADERS, LEADER_NAME_MAX, type TurningPoint } from "@/lib/schemas";
import { Button, Card, ErrorNotice, Spinner } from "./ui";

type Search =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string; retryable: boolean }
  | { status: "unrecognized"; name: string }
  | { status: "found"; leaderName: string; turningPoints: TurningPoint[] };

type Start =
  | { status: "idle" }
  | { status: "loading"; choice: TurningPoint }
  | { status: "error"; choice: TurningPoint; message: string };

export function NewGame() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [start, setStart] = useState<Start>({ status: "idle" });

  async function findTurningPoints(leaderName: string) {
    setSearch({ status: "loading" });
    setStart({ status: "idle" });
    try {
      const result = await api.suggestTurningPoints(leaderName);
      setSearch(
        result.recognized
          ? { status: "found", ...result }
          : { status: "unrecognized", name: leaderName },
      );
    } catch (error) {
      const retryable = error instanceof ApiClientError ? error.retryable : true;
      setSearch({ status: "error", message: errorMessage(error), retryable });
    }
  }

  async function startGame(leaderName: string, choice: TurningPoint) {
    setStart({ status: "loading", choice });
    try {
      const session = await api.createSession({ leaderName, turningPoint: choice });
      router.push(`/play/${session.id}`);
    } catch (error) {
      setStart({ status: "error", choice, message: errorMessage(error) });
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length >= 2) void findTurningPoints(trimmed);
  }

  function pickExample(example: string) {
    setName(example);
    void findTurningPoints(example);
  }

  const busy = search.status === "loading" || start.status === "loading";

  return (
    <Card>
      <h2 className="text-lg font-semibold">Start a new story</h2>
      <p className="mt-1 text-sm text-stone-600">
        Name a well-known business leader. We will find real turning points in their career for you
        to replay.
      </p>

      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="leader" className="sr-only">
          Business leader
        </label>
        <input
          id="leader"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={LEADER_NAME_MAX}
          placeholder="e.g. Steve Jobs"
          disabled={busy}
          className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-500"
        />
        <Button type="submit" disabled={busy || name.trim().length < 2}>
          Find turning points
        </Button>
      </form>

      <div className="mt-4 space-y-3">
        {search.status === "loading" && <Spinner label="Looking through their career…" />}
        {search.status === "error" && (
          <ErrorNotice
            message={search.message}
            onRetry={search.retryable ? () => findTurningPoints(name.trim()) : undefined}
          />
        )}
        {search.status === "unrecognized" && (
          <UnrecognizedLeader name={search.name} onPick={pickExample} />
        )}
        {search.status === "found" && (
          <TurningPointList
            leaderName={search.leaderName}
            turningPoints={search.turningPoints}
            start={start}
            disabled={busy}
            onPick={(choice) => startGame(search.leaderName, choice)}
          />
        )}
      </div>
    </Card>
  );
}

function UnrecognizedLeader({ name, onPick }: { name: string; onPick: (name: string) => void }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p>
        We could not match &ldquo;{name}&rdquo; to a well-known business leader, and we would rather
        not invent facts. Try one of these:
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLE_LEADERS.map((example) => (
          <Button key={example} variant="secondary" onClick={() => onPick(example)}>
            {example}
          </Button>
        ))}
      </div>
    </div>
  );
}

function TurningPointList({
  leaderName,
  turningPoints,
  start,
  disabled,
  onPick,
}: {
  leaderName: string;
  turningPoints: TurningPoint[];
  start: Start;
  disabled: boolean;
  onPick: (choice: TurningPoint) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium">Pick a moment in {leaderName}&rsquo;s career:</p>
      <ul className="mt-2 grid gap-3">
        {turningPoints.map((point) => {
          const isChosen = start.status !== "idle" && start.choice === point;
          return (
            <li key={point.title}>
              <button
                onClick={() => onPick(point)}
                disabled={disabled}
                className="w-full rounded-lg border border-stone-200 p-4 text-left transition hover:border-stone-400 hover:bg-stone-50 disabled:opacity-60"
              >
                <span className="text-xs font-medium tracking-wide text-stone-500 uppercase">
                  ~{point.year}
                </span>
                <span className="mt-1 block font-medium">{point.title}</span>
                <span className="mt-1 block text-sm text-stone-600">{point.summary}</span>
              </button>
              {isChosen && start.status === "loading" && (
                <div className="mt-2">
                  <Spinner label="Setting the scene…" />
                </div>
              )}
              {isChosen && start.status === "error" && (
                <div className="mt-2">
                  <ErrorNotice message={start.message} onRetry={() => onPick(point)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
