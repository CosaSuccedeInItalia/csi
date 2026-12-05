# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/backend apps/backend
RUN pnpm --filter @csi/shared build \
  && pnpm --filter @csi/backend prisma:generate \
  && pnpm --filter @csi/backend build

FROM base AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl python3-venv \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 10001 csi \
  && useradd --system --uid 10001 --gid csi --home-dir /tmp --shell /usr/sbin/nologin csi

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --prod

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/backend/dist apps/backend/dist
COPY --from=build /app/apps/backend/prisma apps/backend/prisma
RUN python3 -m venv /opt/camera-python \
  && /opt/camera-python/bin/pip install --no-cache-dir pymupdf==2.2
ENV PATH="/opt/camera-python/bin:$PATH"
COPY apps/backend/docker-entrypoint.sh apps/backend/docker-entrypoint.sh

WORKDIR /app/apps/backend
RUN chmod 755 docker-entrypoint.sh \
  && pnpm exec prisma generate \
  && chown -R csi:csi /app

USER csi
ENV NODE_ENV=production
ENV HOME=/tmp
EXPOSE 3001
ENTRYPOINT ["/app/apps/backend/docker-entrypoint.sh"]
CMD ["api"]
