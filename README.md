# In Their Shoes

An AI business-decision game. You enter the name of a well-known business leader, and the AI suggests 2–3 real turning points in their career. You pick one and play 4 rounds: you read a short scenario, type what you would do, and the AI writes the consequences and the next complication. After round 4, an epilogue compares your path with what the leader actually did. Every turn is saved, so you can resume a story later.

**Live demo:** [in-their-shoes-roan.vercel.app](https://in-their-shoes-roan.vercel.app) · **Repository:** [github.com/stackvoid11/in-their-shoes](https://github.com/stackvoid11/in-their-shoes)

## Run locally

Requirements: Node.js 22+, a free [Neon](https://neon.tech) Postgres database, and a free [Google AI Studio](https://aistudio.google.com/apikey) API key.

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run db:migrate           # creates the tables in your Neon database
npm run dev                  # http://localhost:3000
```

| Variable                     | Required | What it is / where to get it                                                                                                                   |
| ---------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | yes      | Neon connection string: Neon console → your project → **Connect**                                                                              |
| `LLM_PROVIDER`               | no       | `gemini` (default) or `groq`                                                                                                                   |
| `LLM_MODEL`                  | yes      | Model ID, e.g. `gemini-3.5-flash-lite`. Check the free limits on your project's rate-limit page in AI Studio. For Groq: `openai/gpt-oss-120b`. |
| `LLM_API_KEY`                | yes      | Google AI Studio → **Get API key** (or a Groq key from console.groq.com)                                                                       |
| `AI_HOURLY_LIMIT_PER_PLAYER` | no       | AI calls per player per hour (default 30)                                                                                                      |
| `AI_DAILY_LIMIT_GLOBAL`      | no       | AI calls per day for the whole app (default 300)                                                                                               |

## Scripts

| Script                | What it does                                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Start the dev server                                                                                                                                                                          |
| `npm run build`       | Production build (`npm start` serves it)                                                                                                                                                      |
| `npm run lint`        | ESLint and Prettier check (`npm run format` fixes formatting)                                                                                                                                 |
| `npm run typecheck`   | TypeScript in strict mode, no emit                                                                                                                                                            |
| `npm test`            | Vitest unit tests (fake LLM, in-memory store, no network)                                                                                                                                     |
| `npm run smoke`       | Plays one full 4-round session against the real LLM and DB from `.env.local` (6 AI calls), prints the transcript, then deletes the session. Optional leader: `npm run smoke -- "Indra Nooyi"` |
| `npm run db:migrate`  | Applies the SQL migrations in `drizzle/` to `DATABASE_URL`                                                                                                                                    |
| `npm run db:generate` | Generates a new migration after changing `src/server/db/schema.ts`                                                                                                                            |

## Deployment

The live demo runs on this setup:

- **Hosting:** Vercel (Hobby plan), connected to the GitHub repository. Every push to `main` deploys automatically. Settings are the detected Next.js defaults.
- **Database:** Neon Postgres in AWS us-east-1. Vercel's default function region for new projects, `iad1` (Washington, D.C.), is in the same area, so no region setting is needed.
- **Environment variables** (Vercel → Project → **Settings → Environment Variables**): `DATABASE_URL`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`. They are used on the server only; none is prefixed with `NEXT_PUBLIC_`. The two optional limit variables are not set, so their defaults apply.
- **Migrations:** run locally with `npm run db:migrate`, with `DATABASE_URL` in `.env.local` pointing to the same Neon database. Vercel does not run them.
- **Function duration:** AI routes set `maxDuration = 60`. The worst case is two LLM attempts at 25 s each plus a few database queries, which fits; Hobby allows up to 300 s.

To deploy your own copy: import the repo in Vercel (**Add New → Project**), add the four variables, run `npm run db:migrate` against your database, then deploy.

## Technical decisions and trade-offs

- **Stack:** Next.js App Router with TypeScript in strict mode, Postgres on Neon with Drizzle ORM (SQL migrations checked in), Tailwind, Zod and Vitest. One app holds the UI and the API, and everything runs on free tiers.
- **Thin layers:** `src/app` contains routes only. `src/server/game/service.ts` is the only place that knows the game rules. It depends on an `LlmClient` and a `GameRepository` interface, so tests can run it with a fake LLM and an in-memory store.
- **Anonymous players instead of accounts:** each browser gets a random `player_id` in an httpOnly cookie, and sessions are scoped to it. There is no sign-up, but stories don't follow you to another browser and are lost if cookies are cleared.
- **Fixed 4 rounds:** this keeps stories short, costs predictable and the prompt small. The full story is sent on every turn with no summarisation. After round 4 the session is completed and read-only.
- **Structured output with validation:** each LLM call requests JSON using a schema generated from Zod (`z.toJSONSchema`), and the result is validated with the same Zod schema. It retries once on invalid output or a transient error, then returns a typed error that the UI shows with a **Retry** button.
- **Persistence per turn, LLM first:** a decision request calls the LLM first. It then writes the decision, outcome and next scenario (or the epilogue) together with the session update in one atomic Neon batch. A failed AI call never leaves a half-saved round. A unique key on `(session_id, round, kind)` plus the round number sent with each request block double submits and stale tabs.
- **Prompt-injection hygiene:** the player's text is length-limited, wrapped in `<player_decision>` delimiters (any delimiters the player types are stripped), and the model is told to treat it only as an in-story decision. Output is rendered as plain text.
- **Quota protection:** a DB-based limit applies to AI calls per player per hour and to the app as a whole per day. The global cap is needed because a cookie can be cleared.
- **Provider via env:** Gemini (`@google/genai`) is the default. Groq is a fallback called through its OpenAI-compatible API with plain `fetch`, using best-effort JSON-schema mode since Zod validates anyway.
- **Left out because of the timebox:** accounts and cross-device sync, streaming responses, undoing a decision, sharing a story, end-to-end browser tests, i18n. The AI's historical facts are not checked against a source; the prompts only ask for widely documented events.
- **Known dev-only advisory:** `npm audit` flags an old `esbuild` used by `drizzle-kit`. It affects a local dev server only and is not deployed.

## How AI was used during development

- I gave Claude Code a detailed brief and asked for a plan first. It checked the current Gemini and Groq docs for free-tier model IDs and the structured-output API, wrote the plan, and waited for my approval before writing code.
- It implemented the app milestone by milestone, running lint, typecheck and tests after each one. I reviewed every milestone.
- What I accepted, changed or rejected: _<!-- TODO(owner) -->_
- Where the AI was wrong or needed correction: _<!-- TODO(owner) -->_

## How results were verified

- **Automated:** `npm run lint`, `npm run typecheck`, `npm test` (29 tests) and `npm run build` all pass. The tests cover:
  - round progression, completion after round 4, and rejecting decisions on a completed session
  - stale and duplicate rounds, ownership checks, and rate limits
  - that a failed LLM call writes nothing
  - valid and invalid samples for every LLM output schema, and decision delimiting
  - the LLM client's retry and timeout behaviour
- **Real integration:** `npm run smoke`. Results: _<!-- TODO(owner) -->_
- **Manual checklist.** Results: _<!-- TODO(owner) -->_
  - [ ] Happy path: leader → turning point → 4 decisions → epilogue
  - [ ] An unknown name (e.g. "asdf qwerty") shows a friendly message with example names
  - [ ] Refreshing mid-session restores the same round
  - [ ] Resume in a second tab; submitting from the stale tab shows a message with **Reload**
  - [ ] A completed session is read-only (no form; the API returns 409)
  - [ ] With a wrong `LLM_API_KEY`, an error with **Retry** appears and the session is unchanged
  - [ ] Delete removes the session from the list

## Project structure

```
drizzle/              SQL migrations (generated by drizzle-kit)
scripts/smoke.ts      end-to-end run against the real LLM and DB
src/app/              pages (home, play/[id]) and API route handlers (api/…)
src/components/       client UI: NewGame, SessionList, PlayView, ui primitives
src/lib/              shared Zod input schemas, DTO types, browser API client
src/server/game/      game service (rules), repository interface, rate limit, errors
src/server/llm/       LlmClient: structured client (validation and retry), Gemini, Groq, fake
src/server/prompts/   prompt builders and output schemas, one per step
src/server/db/        Drizzle schema, Neon client, repository
src/server/http.ts    player cookie, request parsing, error → HTTP mapping
tests/                Vitest unit tests and test doubles
```
