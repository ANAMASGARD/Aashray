# Checks and test isolation

Use npm with Node.js 24 or newer and Chromium. `npm ci` installs the single lockfile. Run `npm ls --all` and `npm audit` to inspect peer compatibility and advisories.

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run db:generate
```

The default Vitest run skips local-database tests until `TEST_DATABASE_URL` is set. Default Playwright starts or reuses port 3000 and checks public pages, mobile width, anonymous API access and the isolated simulation. A configured Clerk development instance is used for the unauthenticated API response.

## Full local suite

Use a **disposable** local PostgreSQL instance with the PostGIS and pgvector extension packages installed and a database named `aashray_test`. These tests create records and exercise outbox recovery. Never use a shared database. The test URL guard requires an explicit loopback IPv4 address, port, credentials and this database name. Use a shell scoped to the tests. Substitute your actual local URL below.

```sh
export TEST_DATABASE_URL='postgresql://user:password@127.0.0.1:5432/aashray_test'
DATABASE_URL_UNPOOLED="$TEST_DATABASE_URL" npm run db:migrate
npm test
npm run test:e2e
unset TEST_DATABASE_URL
```

The integration tests use real database transactions and extensions. They exercise concurrent submissions and correlation, stale and deleted Clerk accounts with synthetic signatures, official knowledge lookup, ADK persistence, per-user notifications, retry backoff and role separation. The Clerk batch test executes the compiled statements over local PostgreSQL. It does not contact Neon HTTP. The ADK runner test stubs the Gemini transport.

For the extended Playwright scenario, `tests/fixture.mjs` copies only application sources and dependencies into a temporary directory on Linux. It starts Next.js on 127.0.0.1 port 3101 with fixture accounts and mocked external APIs. This test harness uses GNU cp and needs space for the dependency copy. It never copies .env files or modifies runtime authentication in the project. The test exercises Telegram ingestion, a location follow-up, browser recording with synthetic audio, a voice draft, reload, confirmation, photo upload, incident separation, staff alerts, live map list updates and review. It uses local Workflow execution. It does not prove OAuth, speech accuracy, real external storage, WebGL tiles or Vercel hosting.

## Opt-in providers

After supplying development credentials, run `npm run test:live`. Tests without corresponding variables are skipped. Configured checks may use paid API quota. They check database extensions, embeddings, bot identity, Blob listing and speech synthesis. Set `TEST_AUDIO_PATH` only for a short authorized speech fixture with a Gnani key. No Telegram messages or emergency calls are sent. Verify Clerk OAuth, signed deliveries, Gemini multimodal processing, route rendering and hosted Workflow recovery separately in a controlled environment. Never test a live reporting group.
