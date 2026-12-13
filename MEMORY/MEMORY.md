# Aashray project memory

## Baseline as of 13 December 2026

- The project is **Aashray**. The npm package is `aashray` and the canonical repository is [ANAMASGARD/Aashray](https://github.com/ANAMASGARD/Aashray) on `main`.
- The original local checkout and development services use the earlier spelling `aashary`. Reuse the existing Clerk development instance and dedicated Neon project when maintaining this environment. The spelling difference does not require a new database.
- The landing page remains the Next.js starter. No custom sign-in screens, authenticated pages, or account controls have been added.
- The development integration uses Clerk with Google, Facebook, and GitHub enabled. Production credentials, a hosted endpoint, and end-to-end social sign-in still need verification.

## Where changes belong

| File | Responsibility |
| --- | --- |
| [app/layout.tsx](../app/layout.tsx) | Provides Clerk context without adding visible controls. |
| [proxy.ts](../proxy.ts) | Runs Clerk middleware on API and tRPC paths. Each private route must enforce its own authorization. |
| [next.config.ts](../next.config.ts) | Preserves the original proxy URL so IPv4 loopback requests do not get rewritten to localhost and time out. |
| [db/index.ts](../db/index.ts) | Validates the pooled PostgreSQL URL with Zod and exposes the server-only Drizzle HTTP client. |
| [db/schema.ts](../db/schema.ts) | Defines user profiles and deleted Clerk IDs. |
| [drizzle.config.ts](../drizzle.config.ts) | Loads Next.js environment files and validates the direct migration URL. |
| [Initial migration](../drizzle/0000_clerk_users.sql) | Creates both tables. Applied to the development Neon PostgreSQL 19 database in Singapore. |
| [Webhook handler](../app/api/webhooks/clerk/route.ts) | Verifies deliveries and synchronizes user profiles. |
| [Relay script](../scripts/clerk-webhooks.mjs) | Forwards development events to port 3000 without printing profile payloads. |
| [Nginx configuration](../nginx/aashray.conf) | Optional same-host HTTPS reverse proxy template. No live domain is configured. |

## Data integrity

Clerk owns identity and authentication. The database stores profile fields for application use. Use the Clerk ID for joins because the primary email may change or be absent.

The webhook must remain accessible without a Clerk browser session. It verifies the original signed request with the endpoint secret. Missing configuration returns 500, invalid signatures return 400, and handled or unrelated signed events return 204. Database errors must reach the caller so failed deliveries can be retried.

Each Neon batch takes a transaction-scoped advisory lock for the Clerk ID. A profile update must be newer than the stored Clerk timestamp. Deletion removes the profile and records its ID separately. A replay after deletion cannot restore the profile. Removing those retained IDs would change that guarantee.

## Maintenance and verification

- Follow [the setup guide](../README.md) for local environment variables, migrations, and the relay. Never store keys, relay URLs, database credentials, or real webhook payloads in this file.
- Keep the pooled and direct URLs on the same Neon branch. Review generated SQL before applying it. Add a new migration for later changes instead of editing the applied one.
- The npm override for `@esbuild-kit/core-utils` resolves the vulnerable esbuild version pulled in by Drizzle Kit. Recheck it when upgrading Drizzle Kit with `npm ci`, `npm audit`, and `npm run db:generate`.
- Run `npm run lint` and `npm run build` separately. For a proxy regression check, start on `127.0.0.1:3000`. The public root should return 200 and a missing API route should return 404 promptly.
- Signed synthetic deliveries were tested against Neon, including relay forwarding, duplicate updates, older events, repeated deletion, and replay after deletion. Invalid signatures were rejected and test records were removed. These were manual checks. There is no automated integration suite or existing-user backfill.
