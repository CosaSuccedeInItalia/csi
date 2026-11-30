# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/frontend/package.json apps/frontend/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/frontend apps/frontend
COPY scripts/check-release-notes.mjs scripts/check-release-notes.mjs
ARG CSI_RELEASE_VERSION
RUN node scripts/check-release-notes.mjs "$CSI_RELEASE_VERSION" \
  && pnpm --filter @csi/shared build \
  && CSI_RELEASE_VERSION="$CSI_RELEASE_VERSION" pnpm --filter @csi/frontend build

FROM node:22-bookworm-slim AS runtime
RUN groupadd --system --gid 10001 csi \
  && useradd --system --uid 10001 --gid csi --home-dir /tmp --shell /usr/sbin/nologin csi

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV HOME=/tmp

COPY --from=build --chown=csi:csi /app/apps/frontend/.next/standalone ./
COPY --from=build --chown=csi:csi /app/apps/frontend/.next/static ./apps/frontend/.next/static

USER csi
EXPOSE 3000
# Docker sostituisce HOSTNAME con l'id del container. Lo rimettiamo a 0.0.0.0
# prima di Next, senza uno script di shell: su Windows il CRLF romperebbe lo shebang.
CMD ["node", "-e", "process.env.HOSTNAME='0.0.0.0'; require('./apps/frontend/server.js')"]
