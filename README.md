# ShopMind

Production monorepo for **ShopMind** — currently at **Day 1 / Milestone M1 (Skeleton)**.

See [docs/architecture.md](docs/architecture.md) for the system topology and [ADR-0001](docs/adr/0001-monorepo-and-gateway-foundation.md) for foundational decisions.

## Prerequisites

- **Node.js** `>=20.0.0` (LTS recommended)
- **pnpm** `>=9.0.0`
- **Docker** with Compose v2 (for local infrastructure)

## Local Quickstart

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Create local environment file:**
   ```bash
   cp .env.example .env
   ```
3. **Start core infrastructure** (PostgreSQL + pgvector, MongoDB, Redis, RabbitMQ):
   ```bash
   pnpm infra:up
   docker compose -f infra/docker-compose.yml ps
   ```
   _(Optional full stack with Kafka, OpenSearch, and OTel Collector: `pnpm infra:up:full`)_
4. **Build shared package and start the API Gateway:**
   ```bash
   pnpm --filter @shopmind/shared build
   pnpm dev:gateway
   ```
5. **Run verification checks:**
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   ```

## Quick Verification (`curl`)

```bash
# Liveness probe
curl -i http://localhost:3000/healthz

# Readiness probe (postgres, redis, mongo)
curl -i http://localhost:3000/readyz

# Versioned ping with propagated request ID
curl -i http://localhost:3000/api/v1/ping -H "x-request-id: demo-req-123"

# Echo validation failure (RFC 7807 application/problem+json)
curl -i -X POST http://localhost:3000/api/v1/echo \
  -H "Content-Type: application/json" \
  -d '{}'

# Echo valid payload
curl -i -X POST http://localhost:3000/api/v1/echo \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello ShopMind"}'
```

## Milestone M1 Checklist

- [x] `pnpm` workspace monorepo, strict TypeScript (`tsconfig.base.json`), ESLint, Prettier, Git hygiene
- [x] `infra/docker-compose.yml` (core profile + `full` profile), `pgvector` init SQL, baseline OTel Collector config
- [x] `packages/shared` (`@shopmind/shared`): `AsyncLocalStorage` context, Pino logger, RFC 7807 errors, Zod env helper
- [x] `services/gateway` (`@shopmind/gateway`): strict middleware ordering, `/healthz`, `/readyz`, `/api/v1/ping`, `/api/v1/echo`, graceful shutdown, multi-stage `Dockerfile`, Jest + Supertest suite
- [x] Architecture overview, ADR-0001, GitHub Actions CI workflow
- [x] Future-week services and infra folders scaffolded with milestone READMEs only
