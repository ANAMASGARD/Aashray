# Architecture and API

## Processing a report

1. The browser obtains a Clerk session. Only the authorized Telegram webhook can submit as Telegram. Both paths call `submit`. A report, attachment associations, workflow reference, possible urgent notice and outbox item commit together.
2. `pump` leases work using `FOR UPDATE SKIP LOCKED`. It starts a [Vercel Workflow](https://workflow.dev/docs/getting-started/next) with a report ID. The server persists the run ID. A crash before scheduling leaves the job recoverable. A duplicate start is safe for incident links and stage rows.
3. Intake extracts structured claims. Triage stores guidance and a preliminary admin alert before correlation. A preliminary text rule also flags selected danger words at receipt. The immediate 112 link stays visible even if every provider is offline.
4. Spatial, temporal, lexical and semantic retrieval proposes candidates. A short advisory lock serializes final link changes. Each report has at most one current incident. Human merge and split actions retain originals, relationships and audit details.
5. Response regenerates a summary from related claims. A stale summary cannot overwrite a newer incident update. Notifications are stored in PostgreSQL. A second workflow drains external deliveries with bounded retries. Critical alerts are checked again after five minutes.
6. SSE uses persisted notification IDs and honors `Last-Event-ID`. Connections rotate after about 21 seconds. EventSource reconnects and TanStack Query polls every 20 seconds. Refreshing also recovers changes missed during a disconnection.

Voice turns run synchronously, separately from incident workflows. Only confirmation creates a report. Human decisions use transactional commands with persisted audit records. The application does not await a responder API or maintain a live vehicle feed.

## Pages

Public routes are `/`, `/demo`, `/sign-in` and `/sign-up`. `/dashboard` selects a role. `/dashboard/settings` controls voice and alerts. Under `/dashboard/reporter` there are `report`, `voice`, `incidents`, `incidents/[id]`, `resources` and `notifications`. Under `/dashboard/admin` there are `incidents`, `incidents/[id]`, `map`, `notifications`, `resources`, `integrations` and `agents`.

## HTTP contracts

Paths below are relative to `/api`. Errors are JSON with an `error` message, except the standalone Clerk endpoint. Collection offsets are zero-based. Most lists return 50 entries, resources 100 and map bounds up to 500. Coordinates are always longitude then latitude.

| Request | Behavior |
| --- | --- |
| GET health | Process liveness only |
| POST webhooks/clerk or webhooks/telegram | Endpoint-specific verification |
| GET maintenance | Bearer cron secret required |
| POST uploads, GET evidence/[id] | Single binary body, then authenticated private download |
| POST reports, GET reports or reports/[id] | Validated intake and scoped history |
| GET incidents or incidents/[id] | Scoped list or detail with timeline and evidence |
| PATCH incidents/[id] | Admin actions `acknowledge`, `assign`, `resolve`, `reopen`, `verify`, `reject`, `approve`, `merge`, `split`, `correct` or `note`. See `change` in `lib/domain.ts` |
| GET resources or maps/resources | Verified directory filtered by category and optional point |
| GET maps/incidents | Optional bounds in west,south,east,north order |
| POST maps/geocode or maps/directions | Restricted Mapbox requests |
| POST voice/transcribe, voice/stream, voice/respond or voice/synthesize | Recording, PCM, Gemini turn or streamed speech |
| GET voice/sessions/[id] | Owner-only conversation |
| GET events or notifications | Authenticated SSE or inbox |
| POST notifications/[id]/read or /acknowledge | Per-user receipt |
| GET admin/overview, admin/staff, admin/integrations or admin/workflows | Admin monitoring |
| POST admin/workflows/[reportId] or admin/recover | Retry failed work or reconcile the queue |
| GET or POST admin/resources, PATCH admin/resources/[id] | Include hidden listings, add or update |

Status transitions are defined in `lib/domain.ts`. Open incidents can be acknowledged, assigned or resolved. Resolved incidents may be reopened. A merged incident points to its destination. Verification and urgency are independent.
