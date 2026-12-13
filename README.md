# Aashray · आश्रय

**Bridging Crisis and Care**

[Open Aashray](https://aashray-ai.vercel.app) · [Explore the simulated demo](https://aashray-ai.vercel.app/demo)

Aashray brings text, photographs, documents, voice turns and Telegram reports into one review queue. Reporters can track their own submissions. Reviewers compare evidence, correct assessments and manage shared incidents on a map.

This hackathon prototype cannot dispatch responders, diagnose injuries or confirm that help is coming. In an emergency in India, [call 112](https://www.mha.gov.in/emergency-response-support-system-erss). All maps and journeys on the public pages are fictional.

## Start locally

Use a recent Node.js 24 LTS release and npm. The public page and [interactive demo](http://localhost:3000/demo) work without signing in.

```sh
npm ci
# For a new checkout only
test -e .env.local || cp .env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). The isolated demo accepts no real reports. To use private dashboards, configure Clerk and the existing Neon database using [the environment guide](docs/ENVIRONMENT.md). Use only a development target you are authorized to migrate.

```sh
npm run db:generate
# Review drizzle/0001_response.sql and confirm the direct database URL first
npm run db:migrate
npm run dev
```

Do not reset the database. The new migration requires permission to enable PostGIS and pgvector. Use the same branch for both URLs. Never commit credentials. Local Clerk events can be forwarded with `npm run webhooks` in a separate terminal.

## What runs here

- Next.js App Router, React, Tailwind CSS, shadcn/ui, Lucide, Motion, TanStack Query, Zustand, React Hook Form and Zod.
- Clerk accounts and signed profile webhooks, Drizzle ORM with Neon HTTP and transactional PostgreSQL, private Vercel Blob storage.
- Four Google ADK agents with Gemini Flash, Gemini Embedding 2, PostGIS and pgvector. Vercel Workflow coordinates durable steps. Gnani Prisma and Timbre handle speech.
- grammY ingests Telegram messages. Mapbox GL, react-map-gl and Turf render incidents, resource directions and simulated journeys.

All runtime code lives in this project. No additional application server is required. A missing Gemini key leaves submissions available for manual review. Optional integrations require their own credentials. Do not use real emergency data in a demonstration.

## Guides

| Topic | Guide |
| --- | --- |
| Architecture and API | [Architecture](docs/ARCHITECTURE.md) |
| Models and retrieval | [AI agents](docs/AI-AGENTS.md) · [Memory and RAG](docs/MEMORY-AND-RAG.md) |
| Credentials and identity | [Environment](docs/ENVIRONMENT.md) · [Security](docs/SECURITY.md) |
| Services | [Telegram](docs/TELEGRAM-SETUP.md) · [Voice](docs/VOICE-SETUP.md) · [Mapbox](docs/MAPBOX-SETUP.md) |
| Operations | [Deployment](docs/DEPLOYMENT.md) · [Testing](docs/TESTING.md) |
| Walkthrough | [Demo script](docs/DEMO-SCRIPT.md) · [Project memory](MEMORY/MEMORY.md) |

## Checks

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm audit
```

Use the [test guide](docs/TESTING.md) to run the isolated database and workflow scenarios. Live service tests are opt-in.
