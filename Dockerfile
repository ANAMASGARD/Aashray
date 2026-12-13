# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1 WORKFLOW_TARGET_WORLD=@workflow/world-postgres
# Only public browser configuration can be passed to the build.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN
ARG NEXT_PUBLIC_MAPBOX_STYLE_URL=mapbox://styles/mapbox/satellite-streets-v12
COPY . .
RUN npm run build && rm -rf .next/cache && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 \
    WORKFLOW_TARGET_WORLD=@workflow/world-postgres WORKFLOW_POSTGRES_WORKER_CONCURRENCY=4 \
    WORKFLOW_RUN_AHEAD_DEPTH=0
COPY --from=build /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/package.json /app/next.config.ts ./
COPY scripts/cloud-run.mjs ./scripts/cloud-run.mjs
USER node
EXPOSE 8080
CMD ["node", "scripts/cloud-run.mjs"]
