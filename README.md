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
