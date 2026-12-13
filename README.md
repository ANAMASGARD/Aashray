# Aashray

Aashray is a Next.js App Router project with Clerk authentication and user profiles stored in Neon PostgreSQL. The landing page is public. The backend syncs Clerk profile changes without requiring an active browser session.

## Run locally

Use Node.js 22 or newer and npm. You’ll need a Clerk development application and a Neon database.

```sh
git clone https://github.com/ANAMASGARD/Aashray.git
cd Aashray
npm ci
cp .env.example .env.local
```

Fill in `.env.local` before starting the app. Keep credentials out of Git.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk server key for the same instance |
| `DATABASE_URL` | Pooled Neon connection string for application queries |
| `DATABASE_URL_UNPOOLED` | Direct connection string for migrations on the same database and branch |
| `CLERK_WEBHOOK_RELAY_TOKEN` | Private Clerk CLI relay token for local development |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Signing secret for the registered webhook endpoint |

Enable Google, Facebook, and GitHub in Clerk’s social connections. To set up a new development relay, run `npx -y clerk@4.7.1 webhooks token` once and save the token in `.env.local`. In Clerk’s webhook settings, register `https://webhooks.clerk.com/in/<token>/` with that token. Subscribe to `user.created`, `user.updated`, and `user.deleted`, then copy the endpoint’s signing secret into `.env.local`.

```sh
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). In another terminal, run `npm run webhooks`. Keep both processes running for local sync. Reuse the configured token when restarting the relay.

## User sync

Clerk signs each delivery to `POST /api/webhooks/clerk`. The handler verifies the signature before writing to Neon. It uses the Clerk ID as the primary key and stores the primary email, names, username, image URL, and Clerk timestamps.

| Event | Database change |
| --- | --- |
| `user.created` or `user.updated` | Insert the profile or apply a newer version. |
| `user.deleted` | Remove the profile and retain only its ID in `deleted_clerk_users` to prevent stale deliveries from restoring it. |

Sync is asynchronous. Accounts that predate the endpoint need a separate backfill. See [project memory](MEMORY/MEMORY.md) for implementation decisions and verification steps.

## Development checks

```sh
npm run lint
npm run build
npm audit
```

After editing [the Drizzle schema](db/schema.ts), run `npm run db:generate`, inspect the SQL in `drizzle/`, and apply it with `npm run db:migrate`. Commit the SQL and migration metadata together.

## Self-hosting with Nginx

Build with the target Clerk publishable key, set the server environment variables, apply migrations, and run `npm run start -- -H 127.0.0.1 -p 3000` under a process manager.

The [Nginx example](nginx/aashray.conf) assumes Nginx and Next.js share a host. Replace every occurrence of `aashray.example` with your domain and point the certificate paths at your TLS files. Include the file in Nginx’s `http` block, run `nginx -t`, and reload Nginx after the check passes.

Configure the production Clerk application and social credentials separately. Register `https://<your-domain>/api/webhooks/clerk` for the same three events and set the production endpoint’s own signing secret. Hosted deployments receive webhooks directly and do not need the development relay.
