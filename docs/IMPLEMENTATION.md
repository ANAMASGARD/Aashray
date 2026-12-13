# Implementation and verification

Aashray is a [hackathon prototype](https://aashray-ai.vercel.app) backed by Neon. The public demo uses simulated data. No external dispatch is connected.

## Delivered

- [Public, reporter and admin pages and the API](ARCHITECTURE.md) run in the existing Next.js application. The public city and rescue demo use original fictional graphics.
- [Package manifest](../package.json) and [lockfile](../package-lock.json) pin the dependency tree. In particular, Google ADK 2.6.0 pairs with gnani-adk 0.1.2. ESLint 9.39.5 matches the peer ranges of the current React and import lint plugins. npm marks ESLint 9 deprecated. Revisit with the next compatible plugin releases.
- [Migration 0001](../drizzle/0001_response.sql) adds 23 tables to the existing two, including PostGIS points, pgvector HNSW indexes, the transactional outbox, roles, sessions, evidence, audit and review state. The existing migration is unchanged.
- [Setup instructions and every environment variable](ENVIRONMENT.md), [AI](AI-AGENTS.md), [Telegram](TELEGRAM-SETUP.md), [speech](VOICE-SETUP.md), [maps](MAPBOX-SETUP.md), [deployment](DEPLOYMENT.md), [testing](TESTING.md) and [demo walkthrough](DEMO-SCRIPT.md) are available separately.

## Evidence and boundaries

A clean install, dependency tree validation, audit, lint, type checking, production builds and migration generation ran locally. An additional production build succeeded with the Clerk and database keys blank. After testing on disposable local PostgreSQL 17, the response migration was applied to the existing Neon PostgreSQL 19 database on 13 December 2026. The pooled connection verified both migration hashes, all 25 application tables, 16 explicit indexes, PostGIS 3.7.0 and pgvector 0.8.7.

The isolated suite exercised 20 Vitest tests and three Playwright scenarios. Separate service checks verified Neon extensions, Gemini embeddings, Gnani speech synthesis and transcription, private Blob access, Mapbox and Telegram bot identity. The full browser workflow used a temporary app copy, simulated identity, synthetic microphone input and mocked provider boundaries. It exercised the actual local workflow runtime and PostgreSQL, including photo access controls, user history, cross-channel linking, a separate road accident, notification and review. The original checkout served the desktop and mobile public screens. Real Clerk forms displayed Google, Facebook and GitHub and redirected anonymous dashboard visitors. Actual social login and hosted delivery remain unverified.

## Remaining work before using a real environment

1. Configure a trusted administrator. The existing Neon main branch is current. Check migration status separately for any other target.
2. Review browser token restrictions and environment isolation. Index the knowledge collection with **Recover pending jobs**. Populate source-backed facilities through the admin directory.
3. Test provider access, actual microphone and streaming support, multimodal accuracy, mobile browser support, Mapbox WebGL and glTF rendering, and end-to-end hosted Workflow retries. Exercise both languages and use the live probes only with approved keys.
4. Review [security and retention](SECURITY.md). Text and audit retention, redaction, malware screening, operator access and abuse controls require review before using personal data.
5. Authorize and verify a preview before production. External alerts are informational. Administrative approval is an audited database action. There is no connection to dispatch or authenticated responder GPS.

The implementation is intentionally bounded. Uploads use separate requests up to 4 MB each. Microphone input and replies are turn-based, including optional streamed upload and progressive playback. The seeded directory contains the national helpline, with no invented local facilities. The safety collection has two reviewed sources. Search thresholds are heuristics and classification is subject to human correction.
