# ShopMind — Monorepo & Day 1 (M1 Skeleton) Setup Spec for Antigravity

## 1. Objective
Initialize the **ShopMind** production monorepo and complete the **Day 1 / Milestone M1 (Skeleton)** setup:
1. Create the full monorepo directory structure with `pnpm` workspaces, strict TypeScript, ESLint/Prettier, and Git hygiene.
2. Set up local infrastructure in `infra/docker-compose.yml` with healthchecks and named volumes.
3. Implement `packages/shared` (structured Pino JSON logger, RFC 7807 Problem Details errors, Zod env helper).
4. Implement `services/gateway` (Node.js + Express + TypeScript API Gateway) with production middleware ordering, `x-request-id` propagation, Zod request validation, centralized RFC 7807 error handling, `/healthz` & `/readyz` checks, graceful shutdown, multi-stage `Dockerfile`, and Jest + Supertest tests.
5. Add initial architecture docs (`docs/architecture.md`, ADR-0001) and a baseline GitHub Actions CI workflow.

> **Scope Guardrail (Important):** This is **Day 1 (M1)**. Build `packages/shared`, `services/gateway`, `infra/docker-compose.yml`, root tooling, docs, and CI completely and cleanly. Leave all future-week services (`apps/storefront`, `services/bff-graphql`, `services/commerce`, `services/reviews`, `services/catalog`, `services/ai`, `services/mcp-server`, `workers/*`, `proto/`, `eval/`, `infra/helm`, `infra/terraform`, `infra/load-tests`, `infra/chaos`) as minimal scaffolded folders with a short `README.md` stating their planned milestone. Do **not** generate premature stub code for later milestones.

---

## 2. Target Monorepo Layout

Create this exact directory structure under `shopmind/`:

```txt
shopmind/
├── apps/
│   └── storefront/                # [Scaffold only] Next.js App Router + TypeScript + SSE chat
├── services/
│   ├── gateway/                   # [IMPLEMENT DAY 1] Node/Express/TS API Gateway
│   ├── bff-graphql/               # [Scaffold only] NestJS GraphQL BFF + DataLoader
│   ├── commerce/                  # [Scaffold only] Node/Express + gRPC + CQRS/Event Sourcing + Saga + Outbox
│   ├── reviews/                   # [Scaffold only] Node/Express + Mongoose + MongoDB
│   ├── catalog/                   # [Scaffold only] Python FastAPI + gRPC + OpenSearch + pgvector
│   ├── ai/                        # [Scaffold only] Python FastAPI + LangGraph Multi-Agent + Guardrails
│   └── mcp-server/                # [Scaffold only] Model Context Protocol server for catalog tools
├── proto/                         # [Scaffold only] Shared Protobuf definitions (commerce.proto, catalog.proto)
├── workers/
│   ├── outbox-relay/              # [Scaffold only] Transactional Outbox -> Kafka publisher
│   ├── node-worker/               # [Scaffold only] BullMQ + Kafka/RabbitMQ consumers
│   └── embed-worker/              # [Scaffold only] Python embeddings + OpenSearch/pgvector sync
├── packages/
│   └── shared/                    # [IMPLEMENT DAY 1] Pino logger, RFC 7807 errors, request context, env helper
├── infra/
│   ├── docker-compose.yml         # [IMPLEMENT DAY 1] Local data stores + optional full profile
│   ├── postgres/
│   │   └── init.sql               # [IMPLEMENT DAY 1] Enables pgvector extension
│   ├── otel/
│   │   └── otel-collector-config.yaml  # [IMPLEMENT DAY 1] Baseline OTel collector config
│   ├── helm/                      # [Scaffold only]
│   ├── terraform/                 # [Scaffold only]
│   ├── load-tests/                # [Scaffold only]
│   └── chaos/                     # [Scaffold only]
├── eval/                          # [Scaffold only] Search & RAGAS eval datasets
├── docs/
│   ├── architecture.md            # [IMPLEMENT DAY 1] System overview + Mermaid diagram
│   └── adr/
│       └── 0001-monorepo-and-gateway-foundation.md  # [IMPLEMENT DAY 1]
├── .github/
│   └── workflows/
│       └── ci.yml                 # [IMPLEMENT DAY 1] Lint, typecheck, test
├── .editorconfig
├── .env.example
├── .gitignore
├── Makefile
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── README.md
```

---

## 3. Root Tooling & Workspace Configuration

- **Node version:** Node.js 20 LTS (`>=20.0.0`), package manager `pnpm` (v9+).
- **`pnpm-workspace.yaml`:** Include `packages/*`, `services/gateway`, and keep it ready for `apps/*` and `services/*`.
- **Root `package.json` scripts:**
  - `dev:gateway`: runs `services/gateway` in watch mode (`tsx watch`)
  - `build`: builds all workspace packages (`pnpm -r build`)
  - `typecheck`: runs `tsc --noEmit` across workspaces
  - `lint`: runs ESLint across workspaces
  - `format`: runs Prettier check/write
  - `test`: runs unit & integration tests (`pnpm -r test`)
  - `infra:up`: `docker compose -f infra/docker-compose.yml up -d`
  - `infra:up:full`: `docker compose -f infra/docker-compose.yml --profile full up -d`
  - `infra:down`: `docker compose -f infra/docker-compose.yml --profile full down`
- **Root `tsconfig.base.json`:** `strict: true`, `target: "ES2022"`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `esModuleInterop: true`, `skipLibCheck: true`, `forceConsistentCasingInFileNames: true`, `sourceMap: true`.
- **`.env.example`:** Include all local dev variables with safe defaults (`PORT=3000`, `NODE_ENV=development`, `LOG_LEVEL=info`, `POSTGRES_URL`, `MONGO_URL`, `REDIS_URL`, `RABBITMQ_URL`, `SERVICE_NAME=gateway`). Never commit a real `.env` file.
- **`.gitignore`:** Ignore `node_modules/`, `dist/`, `.env`, `.env.local`, `coverage/`, `*.log`, `.DS_Store`, `__pycache__/`, `.venv/`.

---

## 4. Infrastructure (`infra/docker-compose.yml`)

Define a shared bridge network `shopmind-net` and named persistent volumes.

### Core Services (started by default with `infra:up`):
1. **`postgres`** — `pgvector/pgvector:pg16`
   - Port `5432:5432`, DB `shopmind`, user `shopmind`, password `shopmind_dev`
   - Mount `./postgres/init.sql` to `/docker-entrypoint-initdb.d/01-init.sql` containing:
     ```sql
     CREATE EXTENSION IF NOT EXISTS vector;
     CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
     ```
   - Healthcheck: `pg_isready -U shopmind -d shopmind`
2. **`mongo`** — `mongo:7`
   - Port `27017:27017`
   - Healthcheck: `mongosh --eval "db.adminCommand('ping')"`
3. **`redis`** — `redis:7-alpine`
   - Port `6379:6379` with AOF persistence (`--appendonly yes`)
   - Healthcheck: `redis-cli ping`
4. **`rabbitmq`** — `rabbitmq:3-management-alpine`
   - Ports `5672:5672` (AMQP) and `15672:15672` (Management UI)
   - Credentials `shopmind` / `shopmind_dev`
   - Healthcheck: `rabbitmq-diagnostics -q ping`

### Extended Services (under `profiles: ["full"]` so laptops stay light on Day 1):
5. **`kafka`** — `apache/kafka:3.8.0` (single-node KRaft mode, no ZooKeeper), port `9092:9092`
6. **`opensearch`** — `opensearchproject/opensearch:2.17.1` (single-node dev mode, security plugin disabled for local dev), port `9200:9200`
7. **`otel-collector`** — `otel/opentelemetry-collector-contrib:0.111.0`, ports `4317:4317` (gRPC) and `4318:4318` (HTTP), mounted with `./otel/otel-collector-config.yaml`

---

## 5. `packages/shared` (`@shopmind/shared`)

Build a clean, strongly typed internal package exporting:

1. **Request Context (`src/context.ts`):**
   - `AsyncLocalStorage<{ requestId: string }>` helper (`runWithRequestContext`, `getRequestId`).
2. **Structured Logger (`src/logger.ts`):**
   - `createLogger(serviceName: string)` built on `pino`.
   - JSON output in production, readable `pino-pretty` when `NODE_ENV=development` (optional/configurable).
   - Automatically mixes in `service` and `requestId` (from `AsyncLocalStorage` when present).
   - Redacts sensitive headers (`req.headers.authorization`, `req.headers.cookie`).
3. **RFC 7807 Problem Details Errors (`src/errors.ts`):**
   - Base `AppError` class with: `status`, `type`, `title`, `detail`, `code`, `errors` (optional field-level array), `isOperational`.
   - Subclasses: `ValidationError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409), `RateLimitError` (429), `ServiceUnavailableError` (503).
   - `toProblemDetails(err, instance, requestId)` helper returning exact RFC 7807 JSON:
     ```json
     {
       "type": "https://shopmind.dev/errors/validation-error",
       "title": "Validation Failed",
       "status": 400,
       "detail": "One or more request fields are invalid.",
       "instance": "/api/v1/echo",
       "requestId": "550e8400-e29b-41d4-a716-446655440000",
       "errors": [{ "field": "body.message", "message": "Required" }]
     }
     ```
4. **Env Helper (`src/env.ts`):**
   - `parseEnv<T>(schema: ZodSchema<T>, env = process.env): T` that fails fast on startup with a clear list of missing/invalid env vars.

---

## 6. `services/gateway` (`@shopmind/gateway`)

Implement a clean layered Express + TypeScript service (`src/config`, `src/middleware`, `src/routes`, `src/clients`, `src/app.ts`, `src/server.ts`).

### Middleware Order (Strict):
1. `helmet()` and `cors()`
2. **`requestIdMiddleware`**: Reads incoming `x-request-id` (or generates `crypto.randomUUID()`), sets `res.setHeader('x-request-id', requestId)`, attaches to `req.requestId`, and runs downstream inside `runWithRequestContext({ requestId })`.
3. **`pino-http` logger middleware**: Logs request start/completion with method, URL, status, duration, and `requestId`.
4. `express.json({ limit: '1mb' })` + `express.urlencoded({ extended: true, limit: '1mb' })`
5. **Health & Readiness endpoints (outside `/api/v1`):**
   - `GET /healthz`: Fast liveness probe. Returns `200 OK` with `{ status: "ok", service: "gateway", uptimeSeconds, timestamp }`.
   - `GET /readyz`: Readiness probe. Runs parallel connectivity checks with a short timeout (~1500ms) against **PostgreSQL** (`SELECT 1`), **Redis** (`PING`), and **MongoDB** (`ping`). Returns `200 OK` if all are healthy, or `503 Service Unavailable` if any dependency is down, with per-dependency `{ status: "up" | "down", latencyMs }`.
6. **Versioned API Router (`/api/v1`):**
   - `GET /api/v1/ping` -> `{ ok: true, service: "gateway", version: "v1", requestId }`
   - `POST /api/v1/echo` -> Protected by reusable `validateRequest({ body, query, params })` Zod middleware (`body: z.object({ message: z.string().min(1).max(200) })`). Returns `200` with echoed payload + `requestId`, or `400` RFC 7807 `application/problem+json` on invalid input.
7. **404 Not Found middleware**: Throws/passes `NotFoundError` for unmatched routes.
8. **Centralized RFC 7807 Error Handler**:
   - Sets `Content-Type: application/problem+json`.
   - Handles `AppError`, `ZodError`, malformed JSON `SyntaxError` (400), and unexpected errors (500 without leaking stack traces in production).
   - Logs 5xx as `error` and 4xx as `warn` with `requestId`.

### Graceful Shutdown (`src/server.ts`):
- Separate `createApp()` in `src/app.ts` from `app.listen()` in `src/server.ts` so Supertest can test the app cleanly without port conflicts.
- Handle `SIGTERM` and `SIGINT`: stop accepting new connections, close Postgres/Redis/Mongo clients cleanly, force-exit after 10s timeout if hung.

### `Dockerfile`:
- Multi-stage Node 20 Alpine `Dockerfile` (`deps` -> `build` -> `runner` running as non-root `node` user, exposing `3000`).

### Tests (`services/gateway/tests/`):
Write Jest + Supertest tests (injectable/mockable readiness checker so unit/integration tests pass even without Docker running):
1. `GET /healthz` returns `200` and includes `x-request-id` header.
2. Incoming `x-request-id` header is preserved and echoed back.
3. `GET /readyz` returns `200` when all dependencies report up, and `503` when any dependency reports down.
4. `POST /api/v1/echo` returns `200` on valid body and `400` with `Content-Type: application/problem+json` and field errors on invalid body.
5. Unknown route returns `404` with `Content-Type: application/problem+json`.
6. Malformed JSON body returns `400` with `Content-Type: application/problem+json`.

---

## 7. Docs & CI

1. **`docs/architecture.md`**: Short system summary of ShopMind + Mermaid architecture diagram (Storefront -> GraphQL BFF -> API Gateway -> Commerce / Catalog / AI / Reviews / MCP Server -> Postgres+pgvector / Mongo / OpenSearch / Redis / Kafka / RabbitMQ -> OTel Stack).
2. **`docs/adr/0001-monorepo-and-gateway-foundation.md`**: Short ADR explaining why `pnpm` monorepo, Express TypeScript gateway, RFC 7807 errors, `x-request-id` via `AsyncLocalStorage`, and Docker Compose profiles (`default` vs `full`).
3. **`.github/workflows/ci.yml`**: On `push` and `pull_request` to `main`: setup Node 20 + pnpm, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.
4. **Root `README.md`**: Prerequisites, 5-step local quickstart, `curl` examples, and Milestone M1 checklist.

---

## 8. Execution & Verification Checklist (Run Before Finishing)

After generating all files, execute and verify every step below and report the exact output:
1. Run `pnpm install` and confirm clean lockfile resolution.
2. Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` — all must pass with 0 errors.
3. If Docker is running on the machine, run `pnpm infra:up`, wait for containers to be healthy (`docker compose -f infra/docker-compose.yml ps`), start the gateway, and verify:
   - `curl -i http://localhost:3000/healthz` -> `200 OK` + `x-request-id`
   - `curl -i http://localhost:3000/readyz` -> `200 OK` (Postgres, Redis, Mongo all `up`)
   - `curl -i -X POST http://localhost:3000/api/v1/echo -H "Content-Type: application/json" -d '{}'` -> `400` + `application/problem+json`
4. Print a concise summary of created files and any next manual step if Docker wasn't running.
