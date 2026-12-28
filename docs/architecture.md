# ShopMind Architecture Overview

ShopMind is a production-oriented AI commerce platform organized as a `pnpm` monorepo. On **Day 1 (Milestone M1)**, the repository provides the monorepo foundation, shared observability/error utilities (`packages/shared`), the Express/TypeScript API Gateway (`services/gateway`), local Docker Compose infrastructure, and baseline CI.

## System Topology

```mermaid
flowchart LR
  User["User / Browser"] --> Storefront["apps/storefront\n(Next.js App Router + SSE)"]
  Storefront --> BFF["services/bff-graphql\n(NestJS GraphQL + DataLoader)"]
  BFF --> Gateway["services/gateway\n(Node/Express/TS API Gateway)"]

  Gateway --> Commerce["services/commerce\n(Node/Express + gRPC + CQRS/ES)"]
  Gateway --> Catalog["services/catalog\n(FastAPI + gRPC + Hybrid Search)"]
  Gateway --> AI["services/ai\n(FastAPI + LangGraph Multi-Agent)"]
  Gateway --> Reviews["services/reviews\n(Node/Express + Mongoose)"]
  AI --> MCP["services/mcp-server\n(MCP Catalog Tools)"]

  Commerce --> Postgres[("PostgreSQL + pgvector")]
  Commerce --> Kafka[("Kafka (KRaft)")]
  Commerce --> RabbitMQ[("RabbitMQ")]
  Reviews --> Mongo[("MongoDB")]
  Catalog --> OpenSearch[("OpenSearch")]
  Catalog --> Postgres
  Gateway --> Redis[("Redis")]
  Gateway --> Postgres
  Gateway --> Mongo

  Gateway -. OTLP .-> OTel["OpenTelemetry Collector"]
  Commerce -. OTLP .-> OTel
  Catalog -. OTLP .-> OTel
  AI -. OTLP .-> OTel
  Reviews -. OTLP .-> OTel
```

## Day 1 (M1) Request Flow

1. Incoming HTTP request enters `services/gateway`.
2. `helmet()` and `cors()` apply baseline security headers and origin controls.
3. `requestIdMiddleware` preserves or generates `x-request-id`, attaches it to the response, and stores it in `AsyncLocalStorage`.
4. `pino-http` logs structured JSON request lifecycle events enriched with `service` and `requestId`.
5. `express.json` / `express.urlencoded` parse payloads up to `1mb`.
6. Operational probes live outside `/api/v1`:
   - `GET /healthz`: fast liveness check.
   - `GET /readyz`: parallel dependency readiness checks (`postgres`, `redis`, `mongo`) with ~1500ms timeout.
7. Versioned API routes live under `/api/v1` with reusable Zod validation (`validateRequest`).
8. Unmatched routes throw `NotFoundError`, and the centralized error handler emits RFC 7807 `application/problem+json` responses.

## Local Infrastructure Profiles

- **Default (`pnpm infra:up`)**: `postgres` (`pgvector:pg16`), `mongo` (`7`), `redis` (`7-alpine` with AOF), `rabbitmq` (`3-management-alpine`).
- **Full (`pnpm infra:up:full`)**: adds `kafka` (single-node KRaft), `opensearch` (single-node dev mode), and `otel-collector`.
