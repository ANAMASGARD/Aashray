# Deploy Aashray to Google Cloud Run

The [submission](https://aashray-ai.vercel.app) runs on Vercel. This guide describes an independent installation. The Linux image and Postgres worker were tested locally with a disposable database. The cloud commands require an authorized billing project and have not been run against Google Cloud for this entry.

The [Dockerfile](../Dockerfile) builds Next.js and starts [the container entry point](../scripts/cloud-run.mjs) as a non-root user. The public listener uses `PORT`. The queue delivers unsigned Workflow requests on loopback only. Do not expose that listener. Cloud Run needs instance-based billing and a minimum instance because the worker polls after requests end. **Idle capacity, registry storage, provider calls and database usage can cost money.**

## 1. Prepare the project

Use Bash, Git, Node 24, Docker Buildx and an authenticated Google Cloud CLI. Start in a clean checkout. Set the project ID to your own billing-enabled project and choose a supported region near your database. Use a deployer with permission to enable services, create the resources below, push images, deploy Cloud Run, attach the runtime service account and set service IAM. Never grant those deployment permissions to the runtime.

```bash
set -euo pipefail
export PROJECT_ID='replace-with-authorized-project'
export REGION='asia-south1' SERVICE='aashray' REPO='aashray'
gcloud auth login
gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iam.googleapis.com
gcloud artifacts repositories create "$REPO" --location="$REGION" --repository-format=docker
gcloud iam service-accounts create aashray-runtime --display-name="Aashray runtime"
SA="aashray-runtime@$PROJECT_ID.iam.gserviceaccount.com"
gcloud auth configure-docker "$REGION-docker.pkg.dev" --quiet
```

Create the repository and identity only once. On a later release reuse their names. Review [Cloud Run deployment options](https://docs.cloud.google.com/sdk/gcloud/reference/run/deploy) and [billing settings](https://docs.cloud.google.com/run/docs/configuring/billing-settings).

## 2. Provision the data and integrations

Use a new Neon branch with PostGIS and pgvector support, a matching Clerk application, a private Blob store, a separate Telegram test bot and the credentials in the [environment guide](ENVIRONMENT.md). Supply values through a trusted password manager as exported environment variables in this shell. Do not paste secrets into shell history. The URL for the server database is pooled. The migration and worker URLs must be direct, with `sslmode=verify-full`. Use separate least-privileged credentials for ongoing runtime access where available.

```bash
npm ci
: "${DATABASE_URL:?set the pooled Neon URL}" "${DATABASE_URL_UNPOOLED:?set the direct URL}"
export WORKFLOW_POSTGRES_URL="${WORKFLOW_POSTGRES_URL:-$DATABASE_URL_UNPOOLED}"
npm run db:migrate
node_modules/.bin/bootstrap
```

Review migrations and back up the target first. Run the idempotent bootstrap on releases before directing traffic to the new worker. The worker must retain access to its schema and the ability to maintain a direct connection. For an existing installation, restore its stored key ring. Generate the following **once** for a fresh installation.

```bash
export WORKFLOW_POSTGRES_ENCRYPTION_KEYS="$(node -e 'console.log(JSON.stringify([{id:"k1",from:"2026-01-01T00:00:00Z",key:require("node:crypto").randomBytes(32).toString("base64")}]))')"
export CRON_SECRET="$(openssl rand -hex 32)"
export TELEGRAM_WEBHOOK_SECRET="$(openssl rand -hex 32)"
```

Keep older decryption keys when rotating. See [Workflow Postgres World](https://useworkflow.dev/worlds/postgres). No Vercel OIDC or Clerk relay token is needed.

## 3. Bind runtime secrets

Set the full integration values in the environment. Omit entries for unused optional providers. A Clerk webhook signing secret may be added after the first deployment once the URL exists. The first loop creates versioned secrets and records the exact versions in the shell. For later releases reuse the existing bindings. Add versions only for intentional updates.

```bash
names=(DATABASE_URL WORKFLOW_POSTGRES_URL WORKFLOW_POSTGRES_ENCRYPTION_KEYS
  CLERK_SECRET_KEY GOOGLE_API_KEY BLOB_READ_WRITE_TOKEN MAPBOX_SERVER_ACCESS_TOKEN
  TELEGRAM_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET TELEGRAM_ALLOWED_CHAT_IDS
  GNANI_API_KEY ADMIN_CLERK_USER_IDS CRON_SECRET)
if [[ -n "${TELEGRAM_ADMIN_CHAT_ID:-}" ]]; then names+=(TELEGRAM_ADMIN_CHAT_ID); fi
bindings=()
bind_secret() {
  local key="$1" resource="aashray-$1" version
  test -n "${!key}" || return 1
  if ! gcloud secrets describe "$resource" >/dev/null 2>&1; then
    gcloud secrets create "$resource" --replication-policy=automatic
  fi
  version="$(printf '%s' "${!key}" | gcloud secrets versions add "$resource" \
    --data-file=- --format='value(name)')"
  gcloud secrets add-iam-policy-binding "$resource" --member="serviceAccount:$SA" \
    --role=roles/secretmanager.secretAccessor >/dev/null
  bindings+=("$key=$resource:${version##*/}")
}
for key in "${names[@]}"; do bind_secret "$key"; done
secrets="$(IFS=,; echo "${bindings[*]}")"
```

This uses individual [Secret Manager grants and numeric versions](https://docs.cloud.google.com/run/docs/configuring/services/secrets). Keep sensitive values out of build arguments and logs. The direct migration credential does not need to be separately exposed to Next.js.

## 4. Build and deploy from the repository root

Export the public Clerk and Mapbox browser values plus the bot username without an @ prefix. Use a current, restricted browser token. Default model settings are listed in [.env.example](../.env.example). Set explicit model overrides if your account requires them.

```bash
: "${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:?}" "${NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN:?}" "${TELEGRAM_BOT_USERNAME:?}"
IMAGE="$REGION-docker.pkg.dev/$PROJECT_ID/$REPO/$SERVICE:$(git rev-parse --short HEAD)"
docker buildx build --platform linux/amd64 --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
  --build-arg NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN --tag "$IMAGE" --push .
PUBLIC="NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN=$NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN"
CONFIG="APP_MODE=production,DEMO_MODE=false,GOOGLE_GENAI_USE_VERTEXAI=false,TELEGRAM_BOT_USERNAME=$TELEGRAM_BOT_USERNAME"
gcloud run deploy "$SERVICE" --region="$REGION" --image="$IMAGE" --port=8080 \
  --service-account="$SA" --allow-unauthenticated --no-cpu-throttling \
  --min=1 --max=2 --cpu=2 --memory=2Gi --timeout=300 --concurrency=24 \
  --set-secrets="$secrets" --set-env-vars="$PUBLIC,$CONFIG"
URL="$(gcloud run services describe "$SERVICE" --region="$REGION" --format='value(status.url)')"
curl -fsS "$URL/api/health"
curl -fsS "$URL/demo" -o /dev/null
curl -s -o /dev/null -w '%{http_code}\n' "$URL/.well-known/workflow/v1/flow"
```

Expect a healthy JSON response, a reachable demo and an external 404 on the internal route. The public service permits browser and webhook traffic. The app still checks account scope, administrator grants, Telegram secrets and Clerk signatures. If a production Clerk instance requires a custom domain, connect that domain and replace `URL` with its HTTPS origin before continuing.

## 5. Connect the new origin and verify

1. Allow the origin in Clerk and Mapbox. Configure OAuth return URLs. In Clerk, subscribe `$URL/api/webhooks/clerk` to user.created, user.updated and user.deleted. Export its own `CLERK_WEBHOOK_SIGNING_SECRET`, then run the following in the same shell. Preserve this new binding on later releases.
2. Register only the new bot. Telegram supports a single webhook per bot. Registering the Vercel bot here would disconnect it from Vercel.

```bash
bindings=()
bind_secret CLERK_WEBHOOK_SIGNING_SECRET
gcloud run services update "$SERVICE" --region="$REGION" \
  --update-secrets="${bindings[0]}" --update-env-vars="NEXT_PUBLIC_APP_URL=$URL"
export NEXT_PUBLIC_APP_URL="$URL"
node scripts/telegram.mjs register
node scripts/telegram.mjs inspect
```

3. From a signed-out browser check the demo and verify a private API denies access. Use an isolated account to submit a clearly fictional report. Check the map, microphone, editable transcript, private evidence and completed workflow. Test a Telegram reply and a location update in the sandbox group. Check that another account cannot access the case.
4. The Vercel cron configuration has no effect here. Schedule a trusted job at **01:15 UTC daily** to read `CRON_SECRET` from Secret Manager and send `GET /api/maintenance` with a bearer token. For example, run this command in a scheduled Node 24 job with the secret injected and the correct HTTPS origin set. Never store the token in a scheduler URL. The admin recovery control can also retry pending work.

```bash
node -e 'fetch(new URL("/api/maintenance",process.env.NEXT_PUBLIC_APP_URL),{redirect:"error",headers:{Authorization:"Bearer "+process.env.CRON_SECRET}}).then(r=>{if(!r.ok)process.exitCode=1})'
```

For subsequent releases use `gcloud run services update "$SERVICE" --region="$REGION" --image="$IMAGE"` to preserve bindings. Rebuild for browser setting changes. To roll back, inspect `gcloud run revisions list --service="$SERVICE" --region="$REGION"` and route traffic to a compatible prior revision using `gcloud run services update-traffic "$SERVICE" --region="$REGION" --to-revisions=REVISION=100`. Check schema and worker compatibility first. When retiring a sandbox, disable its webhooks and scheduler, drain work and delete the test service to stop idle billing. Review registry, secret and database retention separately.
