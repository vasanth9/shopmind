.PHONY: install dev-gateway build typecheck lint format test infra-up infra-up-full infra-down infra-ps

install:
	pnpm install

dev-gateway:
	pnpm dev:gateway

build:
	pnpm build

typecheck:
	pnpm typecheck

lint:
	pnpm lint

format:
	pnpm format

test:
	pnpm test

infra-up:
	pnpm infra:up

infra-up-full:
	pnpm infra:up:full

infra-down:
	pnpm infra:down

infra-ps:
	docker compose -f infra/docker-compose.yml ps
