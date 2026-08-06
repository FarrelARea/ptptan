# ptptan — Makefile
# Convenience wrappers around the Next.js app located in ./apps
# Usage: `make dev`, `make build`, `make db-migrate`, etc.

APPS        := apps
NPM         := npm
DOCKER      ?= docker compose

.PHONY: help install dev build start lint \
        up down \
        db-generate db-migrate db-deploy db-seed db-studio \
        setup

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies (npm install) in ./apps
	cd $(APPS) && $(NPM) install

setup: install db-generate ## Install deps and generate DB client

## --- App ---

dev: ## Run the Next.js development server
	cd $(APPS) && $(NPM) run dev

build: ## Build the app for production
	cd $(APPS) && $(NPM) run build

start: ## Start the production server (requires `make build`)
	cd $(APPS) && $(NPM) run start

lint: ## Run ESLint
	cd $(APPS) && $(NPM) run lint

## --- Docker ---

up: ## Start local dev database (PostgreSQL via Docker)
	cd $(APPS) && $(DOCKER) up -d

down: ## Stop and remove local dev database containers (data volume persists)
	cd $(APPS) && $(DOCKER) down

## --- Database (Prisma) ---

db-generate: ## Generate the Prisma client
	cd $(APPS) && $(NPM) run db:generate

db-migrate: ## Create and apply a new Prisma migration (dev)
	cd $(APPS) && $(NPM) run db:migrate

db-deploy: ## Apply existing migrations to the database (prod)
	cd $(APPS) && $(NPM) run db:deploy

db-seed: ## Seed the database with demo data
	cd $(APPS) && $(NPM) run db:seed

db-studio: ## Open Prisma Studio
	cd $(APPS) && $(NPM) run db:studio
