import type { TurningPoint } from "@/lib/schemas";

export function words(count: number, word = "lorem"): string {
  return Array.from({ length: count }, () => word).join(" ");
}

export const turningPoint: TurningPoint = {
  title: "Returning to a struggling Apple",
  summary: "Apple is months from bankruptcy and has just bought NeXT.",
  year: 1997,
};

export const validReplies = {
  turningPoints: JSON.stringify({
    recognized: true,
    leaderName: "Steve Jobs",
    turningPoints: [
      turningPoint,
      { title: "Launching the iPhone", summary: "Apple considers entering phones.", year: 2007 },
    ],
  }),
  unrecognized: JSON.stringify({ recognized: false, leaderName: "", turningPoints: [] }),
  openingScenario: JSON.stringify({ scenario: words(150) }),
  nextTurn: JSON.stringify({ outcome: words(90), nextScenario: words(150) }),
  epilogue: JSON.stringify({ outcome: words(120), whatReallyHappened: words(80) }),
};
