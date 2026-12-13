# Aashray project memory

## Working context

Aashray (आश्रय) is the application in [ANAMASGARD/Aashray](https://github.com/ANAMASGARD/Aashray). Its checkout and original Clerk and Neon development services use the older spelling `aashary`. Keep using those services. The linked Vercel project is `aashray-ai`. The baseline deployment shares its database configuration with local development. A code change here does not update Vercel. Verify the target branch before a migration or push.

The app now has public, reporter and administrator experiences. Treat `/demo` and the landing city as synthetic. Never equate an alert, approval, assignment or simulated arrival with external dispatch.

## Invariants

- Read `AGENTS.md` and the installed Next.js guides before framework changes. Use npm and one lockfile. Keep the generated Workflow handlers out of manual edits. `withWorkflow` generates them at build and startup.
- Preserve `skipProxyUrlNormalize` to avoid the IPv4 loopback rewrite problem. The proxy matches private pages, Clerk pages and API routes. It leaves Workflow internals alone. Request-time auth reads and Clerk forms sit inside Suspense boundaries.
- Clerk owns identity. Google, GitHub and Facebook were set up on the development instance. The hosted webhook and local relay have different signing secrets. Keep the original `0000_clerk_users` migration and replay protection. Older users are inserted on demand under the same per-ID lock. Role assignment is server controlled.
- After isolated testing, `0001_response` was applied to the existing Neon `aashary` database on `main` on 13 December 2026. Both migration hashes, 25 application tables, 16 explicit indexes, PostGIS and pgvector were verified over the pooled connection. Review generated geography type quoting when adding spatial fields.
- `db/index.ts` retains Neon HTTP for Clerk batches. `server/store.ts` uses Drizzle over pg for interactive transactions. Dates from raw query results can be strings. Convert them before date arithmetic.
- Shared intake and a transactional outbox are in `server/intake.ts`. Agent state, orchestration and candidate selection live in `server/agents.ts`, `server/pipeline.ts`, `workflows/response.ts` and `server/search.ts`. Every mutation stays in trusted backend code.
- `app/dashboard/[[...path]]` validates page combinations. `app/api/[...path]` routes API calls. Check authorization at both levels. Preserve the explicit signed Clerk route.
- The test-only application copy replaces external providers on loopback. No authentication substitute is included in the running product. Never use production credentials for fixture tests.

## Maintenance

Read [testing](../docs/TESTING.md), [deployment](../docs/DEPLOYMENT.md) and [security](../docs/SECURITY.md). Recheck dependencies with `npm ci`, `npm ls --all` and `npm audit` before removing overrides. Gnani currently constrains ADK to 2.5 or 2.6. The installed Next.js lint plugins require ESLint 9 for a clean peer tree. Revisit when those ranges move. The shipped directory starts with India's national 112 service. Local facilities require a verified source. No third-party production credentials, screenshots, private user data or relay URLs belong here.
