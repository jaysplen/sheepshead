SHELL := /bin/bash

COMPOSE := docker compose

.PHONY: up down logs test seed build clean e2e

up:
	$(COMPOSE) --env-file .env up -d --build

down:
	$(COMPOSE) down --remove-orphans

logs:
	$(COMPOSE) logs -f --tail=200

test:
	pnpm -r test

seed:
	pnpm run seed

e2e:
	SHADE_MIN_DELAY_MS=0 SHADE_MAX_DELAY_MS=0 $(COMPOSE) --env-file .env up -d --build
	bash scripts/wait-for-health.sh
	pnpm exec playwright test
	$(COMPOSE) down --remove-orphans

build:
	$(COMPOSE) --env-file .env build

clean:
	$(COMPOSE) down --remove-orphans --volumes --rmi local
