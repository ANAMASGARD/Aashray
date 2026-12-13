# Environment and account setup

Use [.env.example](../.env.example) for names. Keep local values in `.env.local`. The linked deployment and this checkout previously shared the same Neon target. Verify the target before changes. Never paste service credentials into a report, log or repository. Restart Next after edits and rebuild when public keys change.

| Variables | Source and use |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Local origin or public HTTPS origin for Telegram registration |
| `NEXT_PUBLIC_APP_NAME`, `APP_MODE` | Descriptive placeholders for hosting environments. Brand and runtime security are independent of these labels |
| `DEMO_MODE` | Setting true points the landing Get started button to the isolated demo. The demo is always available at `/demo` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Matching application keys from [Clerk](https://dashboard.clerk.com/) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Keep `/sign-in` and `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Use `/dashboard`. Provider props also set this fallback |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Signing secret for this endpoint only |
| `CLERK_WEBHOOK_RELAY_TOKEN` | Local Clerk development relay only |
| `ADMIN_CLERK_USER_IDS` | Comma-separated Clerk user IDs taken from the trusted dashboard. No emails or public metadata |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Get pooled runtime and direct migration URLs from Connect in the [existing Neon project](https://console.neon.tech/). Keep SSL enabled |
| `GOOGLE_API_KEY`, `GOOGLE_GENAI_USE_VERTEXAI` | [AI Studio](https://aistudio.google.com/apikey) developer key, set Vertex AI to false |
| `GEMINI_LIVE_MODEL` | Optional. Defaults to `gemini-3.8-live`. The server uses the existing `GOOGLE_API_KEY` to mint a single-use token |
| `GEMINI_MODEL`, `GEMINI_FAST_MODEL` | Review and voice models. Defaults in [AI agents](AI-AGENTS.md) |
| `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_DIMENSIONS` | `gemini-embedding-2` and `768` only |
| `GNANI_API_KEY`, `GNANI_STT_MODEL`, `GNANI_TTS_MODEL` | [Gnani](https://app.gnani.ai/voice) key with Prisma v3.0 and Timbre v3.0 access |
| `GNANI_TTS_VOICE`, `GNANI_STT_LANGUAGE`, `GNANI_TTS_LANGUAGE` | Arko, indic-auto, en-IN. See [voice](VOICE-SETUP.md) |
| `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`, `MAPBOX_SERVER_ACCESS_TOKEN` | [Mapbox tokens](https://account.mapbox.com/access-tokens/). Restrict browser origins and use a separate server token |
| `NEXT_PUBLIC_MAPBOX_STYLE_URL` | Mapbox Satellite Streets v12 with globe projection |
| `MAPBOX_PERMANENT_GEOCODING` | False by default. Enable only with permanent storage entitlement |
| `BLOB_READ_WRITE_TOKEN` | Connect an existing private [Vercel Blob store](https://vercel.com/docs/vercel-blob/private-storage) or provision one deliberately for this project. Use its private server token |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | [BotFather](https://t.me/BotFather) bot token and username for filtering addressed group commands. Authentication uses the token |
| `TELEGRAM_WEBHOOK_SECRET` | Generate with `openssl rand -hex 32` |
| `TELEGRAM_ALLOWED_CHAT_IDS`, `TELEGRAM_ADMIN_CHAT_ID` | Explicit reporting chat allowlist and separate staff destination. See [Telegram](TELEGRAM-SETUP.md) |
| `WORKFLOW_RUN_AHEAD_DEPTH` | Optional [Workflow runtime setting](https://workflow.dev/docs/configuration/runtime-tuning). The example sets 0 to wait for writes during concurrent notification and processing steps |
| `CRON_SECRET` | Independently generate another random 32-byte secret for scheduled maintenance |
| `INCIDENT_MATCH_RADIUS_METERS`, `INCIDENT_MATCH_WINDOW_MINUTES`, `INCIDENT_SIMILARITY_THRESHOLD` | Positive radius and time, threshold between 0 and 1. See [retrieval](MEMORY-AND-RAG.md) |

## Clerk

1. Reuse the existing development application. Check Google, GitHub and Facebook in Social connections. Set up production OAuth credentials and return URLs separately on the target Clerk instance.
2. Register `https://<host>/api/webhooks/clerk` for `user.created`, `user.updated` and `user.deleted`. Copy that endpoint's signing secret to the corresponding environment. The hosted endpoint and the local relay have distinct signatures.
3. For local forwarding reuse the configured relay token. For a fresh relay run `npx -y clerk@4.7.1 webhooks token`, register `https://webhooks.clerk.com/in/<token>/` and run `npm run webhooks` beside the development server.
4. Sign in with the intended reviewer account. Copy its user ID from Clerk and set `ADMIN_CLERK_USER_IDS` on the server. Restart or redeploy. Confirm another user is denied admin access. Revocation requires removing the ID and any trusted database admin grant.

A missing optional service should not block public pages. The admin Integrations screen checks presence only. Successful live API calls require separate verification.
