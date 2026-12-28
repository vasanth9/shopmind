# Build from repository root:
#   docker build -f services/gateway/Dockerfile -t shopmind/gateway:local .

FROM node:20-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY services/gateway/package.json services/gateway/package.json
RUN pnpm install --frozen-lockfile --filter @shopmind/gateway...

FROM deps AS build
COPY packages/shared packages/shared
COPY services/gateway services/gateway
RUN pnpm --filter @shopmind/shared build \
  && pnpm --filter @shopmind/gateway build \
  && pnpm deploy --filter @shopmind/gateway --prod /prod/gateway

FROM node:20-alpine AS runner
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app

COPY --from=build --chown=node:node /prod/gateway ./

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "dist/server.js"]
