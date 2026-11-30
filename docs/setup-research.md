# GoalGist: stack research and setup checklist

As of 2026-11-29. This turns the product plan into concrete versions, accounts, keys and decisions needed before Phase 1 (Foundations).

## 1. Stack, with current versions

| Layer | Choice | Latest version (npm, 2026-11-29) | Notes |
| --- | --- | --- | --- |
| Runtime | Node.js 24 LTS | n/a | Machine has Node 20.19.2, which reached end of life in April 2026. Next.js 16 still accepts `>=20.9.0`, but upgrade to 24 LTS. |
| Web app and API | Next.js (App Router, route handlers) | `next` 16.4.6, `react` 19.3.1 | Deployed on Vercel. |
| Styling | Tailwind CSS | `tailwindcss` 4.3.5 | Shared between the web app and the extension UI. |
| Extension framework | WXT (Manifest V3) | `wxt` 0.21.5 | Most recommended framework for new MV3 extensions in 2026; has side panel, popup, background and content-script entrypoints built in. Alternative: Plasmo (React-only, slower maintenance). |
| Auth, database, storage | Supabase (Postgres + pgvector + Auth + Storage) | `@supabase/supabase-js` 2.119.2, `@supabase/ssr` 0.12.7, CLI `supabase` 3.4.0 | Google sign-in. |
| Page extraction | Mozilla Readability | `@mozilla/readability` 0.6.0 | Runs in the content script. |
| AI (chat, briefs, next steps) | Claude via the Anthropic SDK | `@anthropic-ai/sdk` 1.14.0 | Server-side only. See section 4. |
| Embeddings | Separate provider (Claude has no embeddings endpoint) | `openai` 7.65.0 or Voyage | See section 4. |
| Validation and structured output | Zod | `zod` 4.6.7 | Shared schemas for briefs, next steps, digests. |
| Email | Resend | `resend` 6.41.0 | Weekly digest and nudges (Phase 4). |
| Payments | Stripe | `stripe` 23.2.0 | Phase 5. |
| Analytics | PostHog | n/a | Phase 4. |

Suggested repo layout: a pnpm workspace monorepo.

```
goalgist/
  apps/web/          Next.js app + API (Vercel)
  apps/extension/    WXT extension (popup, side panel, background, content scripts)
  packages/shared/   Zod schemas, types, API client
  supabase/          migrations, seed, config (Supabase CLI)
  docs/
```

## 2. Local tools to install

| Tool | Status on this Mac | Install |
| --- | --- | --- |
| Node.js 24 LTS | Node 20.19.2 installed (end of life) | `brew install node@24` or a version manager (fnm, nvm) |
| pnpm | Missing | `corepack enable` then `corepack prepare pnpm@latest --activate` |
| Git | 2.48.1, OK | n/a |
| GitHub CLI `gh` | Missing | `brew install gh`, then `gh auth login` |
| Supabase CLI | Missing | `brew install supabase/tap/supabase` |
| Docker Desktop | 28.3.2, OK | Needed by `supabase start` for a local database |
| Vercel CLI | Missing | `pnpm add -g vercel` (optional; Git integration also works) |
| Google Chrome | Installed | Load the unpacked extension from `apps/extension/.output/chrome-mv3` |

## 3. Accounts, keys and costs

| Service | What you need | Phase | Cost to start |
| --- | --- | --- | --- |
| GitHub (`goalgist` org) | Repo exists. Connect it to Vercel. | 1 | Free |
| Supabase | One project (region close to users). Save the project URL, anon (publishable) key, service role key, database password. Turn on the `vector` extension. | 1 | Free plan: 2 projects, 500 MB database each, paused after 1 week of inactivity. Pro is $25/month and never pauses; needed before beta. |
| Google Cloud | An OAuth consent screen plus OAuth client IDs: one Web client (for Supabase and the web app) and one Chrome extension client. | 1 | Free |
| Vercel | Project linked to the repo; environment variables set. | 1 | Hobby plan is non-commercial only and limits cron jobs to once a day. Pro ($20/month) is required once you charge money. |
| Anthropic (Claude API) | API key in the Console, with a monthly spend limit set. | 2–3 | Pay per token |
| Embeddings provider | OpenAI or Voyage API key. | 2 | `text-embedding-3-small` is $0.02 per 1M tokens; Voyage has a free token allowance. |
| Chrome Web Store | Developer account; one-time registration fee (historically $5). Needs a privacy policy URL. | 5 | ~$5 once |
| Resend | Account and a verified sending domain (DNS records). | 4 | Free: 3,000 emails/month, 100/day, 1 domain |
| Domain | `goalgist.app` (still open per the plan's open questions). | 0–1 | ~$15/year |
| PostHog | Project API key. | 4 | Free tier |
| Stripe | Account; Pro monthly and yearly prices; webhook secret. | 5 | Per-transaction fees |

Environment variables (see `.env.example` once the app is scaffolded):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
OPENAI_API_KEY=            # or VOYAGE_API_KEY
RESEND_API_KEY=            # Phase 4
STRIPE_SECRET_KEY=         # Phase 5
STRIPE_WEBHOOK_SECRET=     # Phase 5
CRON_SECRET=               # protects Vercel cron routes
```

## 4. AI models

Claude handles all generation; embeddings come from another provider. Current Claude models and prices (per 1M tokens, input / output):

| Model | ID | Price | Fit in GoalGist |
| --- | --- | --- | --- |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | Default; best quality for Pro chat and coaching |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 | Middle option |
| Claude Haiku 5.5 | `claude-haiku-5-5` | $0.10 / $0.50 | Cheapest; candidate for the plan's "cheaper model" (free fallback chat, key-point extraction on save) |

Which model serves each tier is a product decision (open question in the plan). Measure quality on real saved goals before choosing a cheaper model for any route.

Useful API features for this product:
- **Structured outputs** (`output_config.format` with a JSON schema) for briefs, next steps and digests with `source_ids`.
- **Prompt caching** for the goal brief and system prompt, which repeat on every chat turn.
- **Message Batches** (50% cheaper) for the nightly next-steps and gap jobs.
- **Effort** (`output_config.effort`): low effort for extraction and short chat answers.
- Opus 5.5 and Sonnet 5.5 can refuse in rare cases (`stop_reason: "refusal"`), so check it before reading output.

## 5. Risks found in research

1. **YouTube transcripts are now gated.** Since 2025–2026 YouTube's caption endpoint (`timedtext`) returns an empty body unless the request carries a proof-of-origin (PO) token. Server-side fetching is unreliable. Options, best first:
   - Read the transcript inside the user's own YouTube tab: a content script in the page's MAIN world reads the player data, or opens the transcript panel and reads it from the page. This uses the user's real session.
   - Fall back to audio transcription (Whisper or similar) for videos without captions, as the plan says (v2).
   - Keep this code in one module and log failures, as the plan says. Prototype it first in Phase 2, since it is the riskiest piece.
2. **Google sign-in from the extension.** No official Supabase guide covers MV3 extensions. The pattern that works: `chrome.identity.launchWebAuthFlow` gets a Google ID token, then `supabase.auth.signInWithIdToken({ provider: 'google', token })`. Pin the extension ID with a `key` in the manifest so the OAuth redirect URI (`https://<extension-id>.chromiumapp.org/`) stays the same between dev and release. Store the Supabase session in `chrome.storage`, not `localStorage`.
3. **Vercel Hobby plan.** Non-commercial only and once-a-day cron. Fine for building; move to Pro before taking payments. Alternatively run scheduled jobs with Supabase `pg_cron`.
4. **Supabase Free pauses after a week of inactivity.** Fine for development; upgrade before the beta.
5. **Background processing time.** Processing a long video (chunk, embed, extract) can be slow. Run it as a queued job (Supabase Queues/pgmq + pg_cron, or Vercel functions, max 300 s), not inside the save request.
6. **Chrome Web Store review.** MV3 does not allow remotely hosted code; all extension code must be bundled. Permissions must match the single purpose; the plan's minimal set (`activeTab`, `scripting`, `sidePanel`, `storage`, `identity`) is right. Reading YouTube pages may also need host permissions for `youtube.com`.

## 6. Decisions needed before Phase 1

| Decision | Recommendation |
| --- | --- |
| Package manager and repo shape | pnpm workspace monorepo (layout above) |
| Extension framework | WXT with React |
| Embeddings provider | OpenAI `text-embedding-3-small` (1,536 dimensions) to start, or Voyage |
| Model per tier | Your call; see section 4 |
| Scheduled jobs | Vercel cron (needs Pro for more than daily) or Supabase pg_cron |
| Launch niche | Indie hackers and developers (as the plan suggests) |

## 7. Phase 1 checklist

- [ ] Install Node 24, pnpm, gh, Supabase CLI
- [ ] Create Supabase project; enable `vector`; set up Google provider
- [ ] Create Google OAuth clients (Web and Chrome extension)
- [ ] Create Anthropic and embeddings API keys; set spend limits
- [ ] Link the GitHub repo to Vercel
- [ ] Scaffold the monorepo: `apps/web` (Next.js), `apps/extension` (WXT), `packages/shared`
- [ ] Write the first migration: `users`, `goals`, `sources`, `chunks`, `briefs`, `next_steps`, `messages`, `usage`, with row-level security
- [ ] Gate: sign in from the extension and create a goal end to end

## Sources

- [Next.js 16 upgrade guide (Node 20.9 minimum)](https://nextjs.org/docs/app/guides/upgrading/version-16)
- [Supabase: Sign in with Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Supabase discussion: social login in web extensions](https://github.com/supabase/supabase/discussions/5787)
- [Supabase automatic embeddings guide](https://supabase.com/docs/guides/ai/automatic-embeddings)
- [Supabase pricing](https://supabase.com/pricing) and [free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)
- [Why YouTube transcript scrapers return empty strings in 2026](https://dev.to/jamhimself/why-your-youtube-transcript-scraper-started-returning-empty-strings-and-how-to-fix-it-in-2026-20ed)
- [youtube-transcript-api issue #592 (PO token required)](https://github.com/jdepoix/youtube-transcript-api/issues/592)
- [WXT: framework comparison](https://wxt.dev/guide/resources/compare)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) and [cron jobs usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Resend: what is Resend pricing](https://resend.com/docs/knowledge-base/what-is-resend-pricing)
- [Chrome Web Store: register your developer account](https://developer.chrome.com/docs/webstore/register)
- [OpenAI text-embedding-3-small](https://developers.openai.com/api/docs/models/text-embedding-3-small)
