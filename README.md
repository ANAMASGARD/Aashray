# Aashray · आश्रय

**From fragmented reports to trusted action.**

[Open Aashray](https://aashray-ai.vercel.app) · [Explore the simulated demo](https://aashray-ai.vercel.app/demo)

Aashray helps Indian community teams, campus operators, NGOs and emergency desks turn scattered Hindi, English and Hinglish reports into a shared case. People can report for free. A reviewer can trace a claim to its source, spot repeated evidence, request clarification and prepare a bilingual handoff.

**Collect → Understand → Correlate → Verify → Coordinate → Handoff**

[How we use Gemini](docs/AI-AGENTS.md) · [What makes the workflow different](docs/TRUST.md) · [Run the four-report demo](docs/DEMO-SCRIPT.md) · [Evaluation results](docs/EVALUATION.md)

**Hack2skill Prompt War · LIFEBridge AI – From Crisis to Action**

Our vertical is emergency reporting. The primary user is a community coordinator deciding what needs urgent human attention when several people describe the same crisis.

### Try it in a minute

1. Open the [interactive case](https://aashray-ai.vercel.app/demo) without an account. Compare a Hindi flood caption with a voice report.
2. Add the forwarded photo. The report count rises from two to three and the possible source count stays at two. A copy adds context without adding an independent witness.
3. Expand the clarification, inspect the reply, verify the practice case and play or pause the simulated journey. These actions stay in the browser.
4. To exercise the database and workflow, run the [isolated four-report demo](docs/DEMO-SCRIPT.md). The [review guide](docs/SUBMISSION.md) links the six evaluation criteria to code and reproducible checks.

**Assumptions.** A location can be approximate. Time, distance and semantic similarity narrow candidate matches. Missing details remain unknown and a reviewer decides whether accounts belong together. English and Hindi are the primary languages. Access to GPS, a microphone and an authenticated account varies by channel.

This hackathon prototype cannot dispatch responders, diagnose injuries or confirm that help is coming. In an emergency in India, [call 112](https://www.mha.gov.in/emergency-response-support-system-erss). The map uses satellite imagery and real listings. Vehicle journeys are simulations. The city on the [About page](https://aashray-ai.vercel.app/about) and the isolated demo are fictional.

## LIFEBridge AI · From crisis to action

![Aashray rescue map with voice and text reporting](docs/images/rescue-map.png)

Try the map at [localhost:3000](http://localhost:3000) with a browser Mapbox token. Choose **Medical help** or **Find shelter**, then tap a location or explicitly allow GPS. The map ranks matching results by straight-line distance. The first result is the default simulation origin. Select another building to change the origin. Select **Simulate ambulance** or **Simulate relief vehicle** to preview a driving route to your pin. Mapbox listings are unconfirmed. Check official guidance before travelling. A building model illustrates a category and does not reproduce the actual site.

| A report about flooding near a school | What Aashray does |
| --- | --- |
| A reporter describes rising water in Hindi or English and adds a photo or screenshot | Captures the original privately after confirmation. Telegram also accepts messages, photos, and short audio from allowlisted chats |
| Gemini processes the submission | Extracts claims, missing details, hazards and preliminary urgency. The system keeps AI output separate from verification |
| More reports arrive | Compares location, time and content against nearby incidents. Reviewers can correct links and verify or reject claims |
| A person needs help | Shows source-linked guidance and a verified resource directory. The response agent proposes actions for human review |
| Someone needs a status update | Offers a limited status summary for copying. The private JSON export can contain sensitive material |

[Ambulance simulation](docs/images/ambulance.png) · [Shelter simulation](docs/images/shelter.png) · [Reviewer heatmap with synthetic reports](docs/images/heatmap.png)

## Talk to Aashray

Choose **Start voice report** and sign in if prompted. The assistant opens in the same panel beside the map. Allow microphone access. You can also choose **Review** under a typed message, then edit your draft and pin without leaving the map. Speak in Hindi, English or both. Interrupt to correct details, end the conversation and review the transcript. Only **Confirm and submit report** creates a case submission. Audio is sent to Google during the call. The turn-based alternative uses Gnani for speech and Gemini for dialogue.

## Report on Telegram

In an approved test chat, send `/help@YourBotUsername`. Reply directly to the bot with the sample photo and a caption such as `/report@YourBotUsername DEMO ONLY. Flood near River School. Number affected unknown.` Reply to its acknowledgement with a location pin or send `/location@YourBotUsername DEMO ONLY, east gate` within 15 minutes. Use `/status@YourBotUsername` to check progress. Group privacy mode can hide unaddressed messages from the bot. See [Telegram setup](docs/TELEGRAM-SETUP.md).

## Review a case

- **Trust and Fusion** show how many original submissions, identities, repeated files and possible sources contributed. Each grouping has a reason. Different identities alone never prove independence.
- **Evidence** separates original statements, AI observations, inferences, contradictions and human reviews. The original value survives a correction.
- **Questions** sends a clarification to the source reporter. A reply is new evidence and runs through the durable pipeline.
- **Share packet** offers a redacted preview, consent, PDF, JSON, bilingual copy, QR and a revocable link. **Handoff** records documented human actions. [Privacy and sharing rules](docs/SHARING.md) apply.
- **Low bandwidth** stores one local draft per account. Return to the form and explicitly send the saved text and pin after connectivity returns. Add media later from the incident.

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
# Review the full migration chain and confirm the direct database URL first
npm run db:migrate
npm run dev
```

Do not reset the database. On a new database the migration chain requires permission to enable PostGIS and pgvector. Use the same branch for both URLs. Never commit credentials. Local Clerk events can be forwarded with `npm run webhooks` in a separate terminal.

## What runs here

- Next.js App Router, React, Tailwind CSS, shadcn/ui with [Neobrutalism](https://neobrutalism.com/) Radix components, Lucide, Motion, GSAP, TanStack Query, Zustand, React Hook Form and Zod.
- Clerk accounts and signed profile webhooks, Drizzle ORM with Neon HTTP and transactional PostgreSQL, private Vercel Blob storage.
- Gemini Live speech and four Google ADK roles with Gemini Flash Lite, Gemini Embedding 2, PostGIS and pgvector. Vercel Workflow coordinates durable steps. Gnani Prisma and Timbre support the alternative turn-based speech mode.
- grammY ingests Telegram messages. Mapbox GL, react-map-gl and Turf render incidents, resource directions and simulated journeys.

All runtime code lives in this project. No additional application server is required. A missing Gemini key leaves submissions available for manual review. Optional integrations require their own credentials. Do not use real emergency data in a demonstration.

## Deployment

The [live application](https://aashray-ai.vercel.app) runs on **Vercel** with managed Workflow. Follow the [Vercel checklist](docs/DEPLOYMENT.md) for environment configuration, migrations and webhooks.

### Deploy to Google Cloud Run

The optional [Cloud Run guide](docs/CLOUD-RUN.md) includes the commands for all five steps. The container and Postgres worker have been tested locally. No Google Cloud service was provisioned for this submission.

1. Select a billing-enabled project and region. Enable Cloud Run, Artifact Registry and Secret Manager. Create the repository and a dedicated runtime identity.
2. Configure a separate Neon database with PostGIS and pgvector. Run `npm ci`, `npm run db:migrate` and `node_modules/.bin/bootstrap` with the direct Workflow connection.
3. Put runtime keys and the Workflow encryption key ring in Secret Manager. Grant the runtime identity read access per secret.
4. Build the [Dockerfile](Dockerfile) for Linux amd64 with only public browser settings. Push the image, then use `gcloud run deploy` with the pinned secrets, port 8080, an always-on CPU and at least one instance for the embedded worker.
5. Check `/api/health`, configure Clerk, Mapbox and a separate Telegram webhook for the new hostname, run a synthetic report and schedule maintenance. Check billing before leaving an instance running.

## Guides

| Topic | Guide |
| --- | --- |
| Architecture and API | [Architecture](docs/ARCHITECTURE.md) |
| Models and retrieval | [AI agents](docs/AI-AGENTS.md) · [Memory and RAG](docs/MEMORY-AND-RAG.md) |
| Credentials and identity | [Environment](docs/ENVIRONMENT.md) · [Security](docs/SECURITY.md) |
| Services | [Telegram](docs/TELEGRAM-SETUP.md) · [Voice](docs/VOICE-SETUP.md) · [Mapbox](docs/MAPBOX-SETUP.md) |
| Operations | [Deployment](docs/DEPLOYMENT.md) · [Testing](docs/TESTING.md) · [Implementation report](docs/IMPLEMENTATION.md) |
| Walkthrough | [Demo script](docs/DEMO-SCRIPT.md) · [Project memory](MEMORY/MEMORY.md) |

## Checks

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run test:isolated
npm run eval
npm run size
npm audit
```

Use the [test guide](docs/TESTING.md) to run the isolated database and workflow scenarios. Live service tests are opt-in.
