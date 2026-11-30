# GoalGist

Get the gist. Take the next step.

A Chrome extension that saves pages and YouTube videos to a goal, answers questions from what you saved, and coaches you to the next step.

## Repo layout

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 16 app and API (deployed to Vercel) |
| `apps/extension` | Chrome extension (WXT, Manifest V3, React): popup and side panel |
| `packages/shared` | Zod schemas and types shared by both apps |
| `supabase/` | Supabase config and SQL migrations |
| `docs/` | Research and setup notes |

## Requirements

Node 24 (`.nvmrc`), pnpm (via `corepack enable`), Docker Desktop (for the local database), Chrome.

## Getting started

```bash
pnpm install
pnpm db:start                         # local Supabase in Docker; prints the URL and keys
cp apps/web/.env.example apps/web/.env.local   # fill in the keys from db:start
pnpm dev:web                          # http://localhost:3000
pnpm dev:ext                          # opens Chrome with the extension loaded
```

Other scripts: `pnpm typecheck`, `pnpm build`, `pnpm db:reset` (re-applies migrations).

## Email and analytics

A daily job (`/api/cron/emails`, scheduled in `apps/web/vercel.json`) sends:

- a **weekly digest** on Sunday for each goal worked on that week,
- one **nudge** with a next step after 3 quiet days,
- one **"keep going or pause?" check-in** after 14 quiet days.

It stops by itself after 3 unclicked emails until the user comes back. Every email has pause and unsubscribe links (plus one-click unsubscribe headers). Emails are built from saved data only, with no AI calls.

Locally, emails go to Mailpit at http://127.0.0.1:54324 unless `RESEND_API_KEY` is set. To run the job by hand (set `CRON_SECRET` in `apps/web/.env.local` first):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:3000/api/cron/emails?dry=1"
```

In development, add `now=2026-12-06T18:00:00Z` to pretend it's another day, or `kind=digest&goal=<goal id>` to send one email straight away.

Analytics: set `POSTHOG_KEY` to send product events (goal opened, saved, asked, step done, email sent and clicked) to PostHog from the server. They contain ids and counts only, never saved content.

Tests: `pnpm test` (email schedule) and `pnpm db:test` (database rules).
