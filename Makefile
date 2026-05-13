SHELL := /bin/bash

COMPOSE := docker compose

.PHONY: up down logs test seed build clean

up:
	$(COMPOSE) --env-file .env up -d --build

down:
	$(COMPOSE) down --remove-orphans

logs:
	$(COMPOSE) logs -f --tail=200

test:
	pnpm -r test

seed:
	pnpm -r --if-present run seed

build:
	$(COMPOSE) --env-file .env build

clean:
	$(COMPOSE) down --remove-orphans --volumes --rmi local
