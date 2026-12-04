"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiClientError, errorMessage } from "@/lib/api-client";
import {
  DECISION_MAX,
  TOTAL_ROUNDS,
  type Epilogue,
  type SessionDetail,
  type StoryTurn,
} from "@/lib/schemas";
import { Button, buttonClass, Card, ErrorNotice, Spinner } from "./ui";

type Submit =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string; retryable: boolean; stale: boolean };

export function PlayView({ initialSession }: { initialSession: SessionDetail }) {
  const [session, setSession] = useState(initialSession);
  const [decision, setDecision] = useState("");
  const [submit, setSubmit] = useState<Submit>({ status: "idle" });

  async function sendDecision() {
    setSubmit({ status: "loading" });
    try {
      const next = await api.submitDecision(session.id, {
        round: session.currentRound,
        decision: decision.trim(),
      });
      setSession(next);
      setDecision("");
      setSubmit({ status: "idle" });
    } catch (error) {
      const apiError = error instanceof ApiClientError ? error : null;
      setSubmit({
        status: "error",
        message: errorMessage(error),
        retryable: apiError?.retryable ?? true,
        stale: apiError?.code === "CONFLICT",
      });
    }
  }

  async function reload() {
    try {
      setSession(await api.getSession(session.id));
      setSubmit({ status: "idle" });
    } catch (error) {
      setSubmit({ status: "error", message: errorMessage(error), retryable: false, stale: true });
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (decision.trim().length >= 3) void sendDecision();
  }

  const rounds = groupByRound(session.turns);
  const isActive = session.status === "active";

  return (
    <div className="space-y-6">
      <header>
        <Link href="/" className="text-sm text-stone-500 hover:text-stone-800">
          ← All stories
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">
          In {session.leaderName}&rsquo;s shoes: {session.turningPoint.title}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          ~{session.turningPoint.year} · {session.turningPoint.summary}
        </p>
        <RoundProgress session={session} />
      </header>

      {rounds.map((turns, index) => (
        <RoundCard key={index} round={index + 1} turns={turns} />
      ))}

      {session.epilogue && <EpilogueCard epilogue={session.epilogue} />}

      {isActive && (
        <Card>
          <form onSubmit={onSubmit} className="space-y-3">
            <label htmlFor="decision" className="block font-medium">
              What do you do? <span className="text-stone-500">(round {session.currentRound})</span>
            </label>
            <textarea
              id="decision"
              value={decision}
              onChange={(event) => setDecision(event.target.value)}
              maxLength={DECISION_MAX}
              rows={4}
              disabled={submit.status === "loading"}
              placeholder="Describe your decision and why, in a sentence or two."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-500"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-stone-500">
                {decision.length}/{DECISION_MAX}
              </span>
              <Button
                type="submit"
                disabled={submit.status === "loading" || decision.trim().length < 3}
              >
                {session.currentRound === TOTAL_ROUNDS ? "Make the final call" : "Decide"}
              </Button>
            </div>
            {submit.status === "loading" && <Spinner label="The story is unfolding…" />}
            {submit.status === "error" && (
              <ErrorNotice
                message={submit.message}
                onRetry={submit.retryable && !submit.stale ? sendDecision : undefined}
              >
                {submit.stale && (
                  <Button variant="secondary" onClick={reload}>
                    Reload
                  </Button>
                )}
              </ErrorNotice>
            )}
          </form>
        </Card>
      )}
    </div>
  );
}

function groupByRound(turns: StoryTurn[]): StoryTurn[][] {
  const rounds: StoryTurn[][] = [];
  for (const turn of turns) (rounds[turn.round - 1] ??= []).push(turn);
  return rounds;
}

function RoundProgress({ session }: { session: SessionDetail }) {
  const label =
    session.status === "completed"
      ? "Completed · read-only"
      : `Round ${session.currentRound} of ${TOTAL_ROUNDS}`;
  return (
    <div className="mt-4">
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: TOTAL_ROUNDS }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${
              i < session.currentRound ? "bg-stone-800" : "bg-stone-200"
            }`}
          />
        ))}
      </div>
      <p className="mt-2 text-xs font-medium text-stone-600">{label}</p>
    </div>
  );
}

const TURN_STYLE: Record<StoryTurn["kind"], { label: string; className: string }> = {
  scenario: { label: "Situation", className: "text-stone-800" },
  decision: {
    label: "Your decision",
    className: "border-l-4 border-stone-800 bg-stone-50 py-2 pl-3 italic text-stone-800",
  },
  outcome: { label: "What happened", className: "text-stone-700" },
};

function RoundCard({ round, turns }: { round: number; turns: StoryTurn[] }) {
  return (
    <Card>
      <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Round {round}</p>
      <div className="mt-3 space-y-4">
        {turns.map((turn) => (
          <div key={turn.kind}>
            <p className="text-xs font-medium text-stone-500">{TURN_STYLE[turn.kind].label}</p>
            <p
              className={`mt-1 leading-relaxed whitespace-pre-line ${TURN_STYLE[turn.kind].className}`}
            >
              {turn.content}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}

function EpilogueCard({ epilogue }: { epilogue: Epilogue }) {
  return (
    <Card className="border-emerald-200">
      <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">Epilogue</p>
      <p className="mt-3 leading-relaxed whitespace-pre-line">{epilogue.outcome}</p>
      <h2 className="mt-5 font-semibold">What really happened</h2>
      <p className="mt-1 leading-relaxed whitespace-pre-line text-stone-700">
        {epilogue.whatReallyHappened}
      </p>
      <Link href="/" className={`mt-5 ${buttonClass()}`}>
        Play another story
      </Link>
    </Card>
  );
}
