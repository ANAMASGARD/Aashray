# Implementation and verification · 13 December 2026

This report records the pre-release checks for Aashray. The approved additive migration is on the existing Neon main branch. The [deployment checklist](DEPLOYMENT.md) covers the linked GitHub and Vercel projects.

## What changed

- **Incident review.** The [ledger and fusion panel](TRUST.md) track originals, later AI analyses, locations, evidence hashes and reviewer corrections. The panel explains candidate decisions and separates reports, account identities, repeated material and possible independent sources. Accepting or rejecting a recommendation records a decision. Use explicit merge, split, link and unlink actions to change membership or relationships.
- **Two-way reporting.** The reporter inbox and Telegram accept follow-ups. A reply is a linked submission and runs through the [four Gemini roles](AI-AGENTS.md). The urgency alert can precede human verification. The directory tracks availability and freshness. A browser can retain a single text and pin draft per account for manual submission after reconnecting.
- **Speech.** From [the local home page](http://localhost:3000), click **Start voice report**, sign in if prompted and allow microphone access. Stay on the map while you talk, review the pin and edit your report. Speak, choose **End conversation** and **Review report draft**. Only the speaker's words prefill the report. Correct the draft and location before confirming. For a test, clear the transcript without submitting. [Voice setup](VOICE-SETUP.md) covers the optional turn-based path.
- **Disclosure.** [Bilingual packets](SHARING.md) support printable text, PDF, JSON, local QR generation and expiring bearer links. The server checks the reporter's scope, approved preview and consent. It stores token hashes. Revocation blocks later retrieval. Authority handoff stages require explicit human actions and references.
- **Continuity.** The same Next.js app preserves Clerk and its signed user sync, Drizzle, Neon, private Blob evidence, Vercel Workflow, Google ADK, Gnani voice, Telegram, the satellite command center, 3D buildings, simulated road journeys and administrator heatmap. The original public presentation is under `/about`. The fictional `/demo` remains isolated.

## Database and API

[0002_trust](../drizzle/0002_trust.sql) extends reports and resource freshness and adds seven tables and three capture triggers. It was tested against disposable PostgreSQL 17 before application to Neon PostgreSQL 19. The pooled connection confirmed all three migration hashes, 32 application tables, three evidence triggers and zero reports immediately after application. The isolated fixtures use a disposable database. Two later live drills created explicitly fictional reports on the hosted system. Do not rerun SQL by hand.

- `POST /api/voice/live` issues a rate-limited single-use Google credential for the current Clerk user. The long-lived key stays server-side.
- `GET /api/incidents/[id]/dossier` returns role-scoped case data. POST actions under the same incident include `review`, `association`, `questions`, `reply`, `preview`, `packet`, `share`, `revoke` and `handoff`. Incident and resource edits extend the existing PATCH routes.
- `GET /packet` serves a standalone reader. `POST /packet` checks an expiring token without putting it in the server URL. See the [API inventory](ARCHITECTURE.md).

## Verification

| Check | Observed result |
| --- | --- |
| Lint, TypeScript, production build and npm audit | Passed, zero known npm vulnerabilities |
| `npm run test:isolated` | 37 Vitest tests and 5 Playwright scenarios passed. Six opt-in provider tests skipped |
| `npm run demo:case` with Mapbox enabled | Three browser scenarios passed, including the four submissions, clarification, PDF download, revocation and practice handoff |
| Hosted Telegram drill | The bot acknowledged a bilingual flood report with one photo and accepted a separate landmark update in a private test group. All four stages completed with category Flood |
| Hosted voice drill | Synthetic English speech entered the live browser session. A confirmed accident report reached all four stages with category Road accident. The flood remained separate |
| Separate Live browser check | Real Google conversation with synthetic English and Hindi speech in sequence. Both produced transcripts and scheduled audio. Only reporter speech reached the editable draft |
| `npm run eval` | Ten synthetic submissions, 31 ms median and 108 ms p95 through preview. All 11 matching pairs grouped, zero false merges across 34 unrelated pairs, zero misses on seven urgent fixtures. See [methodology](EVALUATION.md) |

The replay uses fixed model outputs. It measures local application behavior and excludes live provider latency. It does not establish model accuracy. Follow the [demo script](DEMO-SCRIPT.md) for the exact setup. Use `npm run size` to measure the prospective Git tree and packed history, including new files.

## Before a release

The tested local integrations required no additional keys. The Live model override is optional. Check [environment separation](ENVIRONMENT.md), production Clerk credentials and OAuth, bot allowlists, hosted Workflow recovery and the approved deployment target before rollout. Validate a physical microphone, background noise, interruption timing and mixed-language speech on target devices. A robotic speech fixture did not trigger a response. The isolated four-report demo uses a placeholder image and scripted model output.

Review [security and retention](SECURITY.md) before processing real cases. Opting into narratives can expose personal details in free text. Anyone holding an active link can read its snapshot. Revocation cannot recall downloads. PDF pages are rasterized. Offline drafts exclude attachments and require manual submission. Facility listings need current source checks. No government connection, confirmed responder GPS, real dispatch or automatic emergency calling is implemented.
