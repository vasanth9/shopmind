# ADR-0001: Monorepo and API Gateway Foundation

- **Status:** Accepted
- **Date:** 2026-12-28
- **Milestone:** M1 (Day 1 Skeleton)

## Context

ShopMind will grow into a polyglot distributed system spanning TypeScript services (`gateway`, `bff-graphql`, `commerce`, `reviews`, `storefront`, workers) and Python services (`catalog`, `ai`, `embed-worker`). We need a predictable Day 1 foundation that enforces consistent tooling, observability, error contracts, and lightweight local development without premature scaffolding.

## Decisions

1. **`pnpm` Workspace Monorepo:**
   - Strict workspace isolation, fast content-addressable installs, and first-class internal package linking (`workspace:*`) for `@shopmind/shared`.
   - Future services are reserved as minimal scaffold directories with milestone READMEs only.

2. **Node.js + Express + TypeScript API Gateway (`services/gateway`):**
   - Lightweight, explicit middleware ordering (`helmet` -> `cors` -> `requestId` -> `pino-http` -> body parsing -> health/readiness -> `/api/v1` -> 404 -> error handler).
   - `createApp()` is separated from `server.ts` so Supertest integration tests run deterministically without binding TCP ports or requiring Docker.
   - Readiness checks are injectable and executed in parallel with short timeouts (`1500ms`).

3. **RFC 7807 Problem Details Error Format:**
   - All 4xx/5xx responses use `Content-Type: application/problem+json` with `type`, `title`, `status`, `detail`, `instance`, `requestId`, and optional `errors[]`.
   - Internal stack traces and raw unexpected error messages are suppressed when `NODE_ENV=production`.

4. **`x-request-id` Propagation via `AsyncLocalStorage`:**
   - `packages/shared` exposes `runWithRequestContext` and `getRequestId`, allowing the Pino logger `mixin()` to automatically attach `requestId` across async call chains without threading request objects through every helper.

5. **Docker Compose Profiles (`default` vs `full`):**
   - Core stores (`postgres`, `mongo`, `redis`, `rabbitmq`) start by default so local laptops stay light on Day 1.
   - Heavier services (`kafka`, `opensearch`, `otel-collector`) sit behind `profiles: ["full"]`.

## Consequences

- Shared contracts (`@shopmind/shared`) compile cleanly and must be built before dependent TypeScript workspaces (`typecheck` and `test` scripts orchestrate this automatically).
- All subsequent TypeScript services can reuse `@shopmind/shared` for uniform logs, env validation, and RFC 7807 errors.
- Local onboarding remains fast while still supporting the full distributed topology on demand.
