# Aashray project memory

## Working context

Aashray (आश्रय) is the application in [ANAMASGARD/Aashray](https://github.com/ANAMASGARD/Aashray). Its checkout and original Clerk and Neon development services use the older spelling `aashary`. Keep using those services. The linked Vercel project is `aashray-ai`. The baseline deployment shares its database configuration with local development. A code change here does not update Vercel. Verify the target branch before a migration or push.

The app now has public, reporter and administrator experiences. Treat `/demo` and the illustrated city at `/about` as synthetic. The main map uses real satellite imagery and unconfirmed directory listings. Never equate an alert, approval, assignment or simulated arrival with external dispatch.

## Invariants

- Read `AGENTS.md` and the installed Next.js guides before framework changes. Use npm and one lockfile. Keep the generated Workflow handlers out of manual edits. `withWorkflow` generates them at build and startup.
- Preserve `skipProxyUrlNormalize` to avoid the IPv4 loopback rewrite problem. The proxy matches private pages, Clerk pages and API routes. It leaves Workflow internals alone. Request-time auth reads and Clerk forms sit inside Suspense boundaries.
- Clerk owns identity. Google, GitHub and Facebook were set up on the development instance. The hosted webhook and local relay have different signing secrets. Keep the original `0000_clerk_users` migration and replay protection. Older users are inserted on demand under the same per-ID lock. Role assignment is server controlled.
- After isolated testing, `0001_response` was applied to the existing Neon `aashary` database on `main` on 13 December 2026. Both migration hashes, 25 application tables, 16 explicit indexes, PostGIS and pgvector were verified over the pooled connection. Review generated geography type quoting when adding spatial fields.
- `db/index.ts` retains Neon HTTP for Clerk batches. `server/store.ts` uses Drizzle over pg for interactive transactions. Dates from raw query results can be strings. Convert them before date arithmetic.
- Shared intake and a transactional outbox are in `server/intake.ts`. Agent state, orchestration and candidate selection live in `server/agents.ts`, `server/pipeline.ts`, `workflows/response.ts` and `server/search.ts`. Every mutation stays in trusted backend code.
- `app/dashboard/[[...path]]` validates page combinations. `app/api/[...path]` routes API calls. Check authorization at both levels. Preserve the explicit signed Clerk route.
- The test-only application copy replaces external providers on loopback. No authentication substitute is included in the running product. Never use production credentials for fixture tests.

## Project history · 13 December 2026

- `98589ea` established the Aashray name, Clerk sign-in and user synchronization on Neon. The original folder and service spelling stayed intact.
- `8bbef81` added reporting, private evidence storage, voice intake, the four Gemini agents, retrieval, incident review, notification delivery and Telegram. Vercel was connected at `aashray-ai.vercel.app`. Database connection normalization made certificate verification explicit.
- The command center replaced the public entry screen and became both dashboard home views. The former landing page moved to `/about`. The Mapbox globe uses Satellite Streets, 3D building footprints, project-owned glTF facilities, simulated road journeys and an administrator heatmap. Existing building and vehicle generation scripts live in `scripts/`.
- Addressed Telegram group command parsing was corrected. The configured local reasoning default moved to Gemini 3.5 Flash Lite after the full Flash model timed out. An isolated bilingual webhook test exercised real Google inference and simulated Telegram delivery.
- The trust extension added field-level provenance, immutable reviews, explainable grouping, source counts, reporter questions, versioned bilingual packets, handoff events, freshness and local draft recovery. Distinct identities no longer trigger automatic corroboration.
- With explicit approval, `0002_trust` was applied via Drizzle to the existing Neon main database. The pooled connection verified three matching migration hashes, 32 application tables and three evidence triggers. The shared database contained zero reports immediately after migration.
- Gemini 3.8 Live became the default voice report path. An authenticated test browser sent synthetic speech in English and Hindi in one conversation. Both turns produced transcriptions and audio playback. The 135-character editable draft contained only the reporter’s input. A robotic speech fixture did not trigger voice detection. Keep the optional Prisma and Timbre turn-based path.
- The Docker-based test runner, evaluation fixtures and prospective Git size check are documented in [Testing](../docs/TESTING.md). The release targets GitHub `main` and the linked Vercel project `aashray-ai`. Production settings now specify the Gemini Live model, both Flash Lite roles and the satellite map style. Keep the production Clerk webhook secret distinct from the local relay.

## 13 December 2026 · Prompt War release

- Kept voice capture, transcript editing, confirmation and typed review beside the globe. Adjusted framing for report and directory panels and checked the hosted views.
- Tested a private Telegram photo report and landmark follow-up, plus a separate browser accident drill with synthetic speech. Both completed the four-stage hosted pipeline. In privacy-enabled groups, reply to the bot with media or a pin. Keep drill records separate from live operations.
- Expanded the public simulation, added browser accessibility and privacy checks, and documented the [submission](../docs/SUBMISSION.md). The isolated run passed 37 unit/database checks and five browser scenarios. Six optional provider tests stayed disabled.
- Kept Vercel as the only deployed target. Built a non-root container and tested its Postgres Workflow worker locally, including the missing-provider fallback. The [Cloud Run runbook](../docs/CLOUD-RUN.md) is available for a separate environment. Keep recordings outside Git.

## Maintenance

Read [testing](../docs/TESTING.md), [deployment](../docs/DEPLOYMENT.md) and [security](../docs/SECURITY.md). Recheck dependencies with `npm ci`, `npm ls --all` and `npm audit` before removing overrides. Gnani currently constrains ADK to 2.5 or 2.6. The installed Next.js lint plugins require ESLint 9 for a clean peer tree. Revisit when those ranges move. The shipped directory starts with India's national 112 service. Local facilities require a verified source. No third-party production credentials, private screenshots, real user data or relay URLs belong here.
