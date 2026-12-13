# Working on Aashray

Aashray is an India-focused emergency reporting and human review application. Citizen safety, ownership checks and clear provenance take precedence over presentation. Preserve the generated Next.js blocks below.

## Start here

1. Read [project history](MEMORY/MEMORY.md), [architecture](docs/ARCHITECTURE.md), [Gemini roles](docs/AI-AGENTS.md) and the relevant installed Next.js guide.
2. Use Node 24+ and npm with the committed lockfile. Check the current worktree. Do not overwrite unrelated edits. Generated dependencies, caches, test output, captured media and environment files stay out of Git.
3. Run `npm ci` for a clean checkout and `npm run dev` for the app. Never edit generated Workflow handlers. `next.config.ts` preserves the Clerk loopback rewrite and wraps Next with Workflow.

For release checks see [the review guide](docs/SUBMISSION.md). Keep the hosted Vercel workflow separate from the [self-hosted Postgres worker](docs/CLOUD-RUN.md). Test migrations only on an approved target. Run `npm run size` before pushing to the single submission branch.

## Code boundaries

- `app/` holds the routes. `components/` holds the map, dashboard and report UI. Keep the map first on public and signed-in entry routes. Keep the simulated demo clearly labeled.
- `lib/domain.ts` and `lib/trust.ts` define shared contracts. Validate incoming data on the server. Authorize each case, report, media object and share independently. Check admin privileges again in mutation handlers.
- `server/intake.ts` and `server/pipeline.ts` own report state. Preserve source keys, transaction locks and outbox semantics. Each new reply is a separate report linked to the original. Never discard a conflicting claim. Follow current report membership when reading the ledger.
- `server/agents.ts` uses Google ADK for four roles. Model output is untrusted. Only humans can verify evidence or record a response. Keep public sharing behind preview, scoped authorization and explicit consent. Never log keys, bearer links, private transcripts or exact incident locations.
- `server/live.ts` issues short-lived Live sessions. Never send a Google API key to a browser. End microphone capture and playback on exit. Preserve an editable reporter-only draft and require confirmation.
- `db/schema.ts` and `drizzle/` are authoritative. Generate and inspect migrations, including handwritten SQL triggers. Never rewrite an applied migration or reset a shared database. Check the target before migration. Local and hosted configurations can share Neon main.
- Do not contact emergency services or use real chats in tests. Use synthetic data. No release, remote push, webhook changes or production changes without authorization.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:isolated`, `npm run eval`, `npm audit` and `npm run size`. Install Playwright Chromium first. The isolated suite uses Docker on Linux by default. See [testing](docs/TESTING.md) for an existing disposable database or optional provider checks. Keep both the prospective file tree and Git pack below 10,000,000 bytes. Record measured results separately from assumptions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
