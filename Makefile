.PHONY: init up down demo test lint typecheck format migrate fixtures logs release-docs backup-smoke load-report screenshots

PNPM ?= pnpm
COMPOSE ?= docker compose

init:
	$(PNPM) install
	mkdir -p secrets
	@if [ ! -f secrets/master.key ]; then \
		openssl rand -base64 32 > secrets/master.key; \
		chmod 600 secrets/master.key; \
		echo "Generated secrets/master.key"; \
	fi
	@if [ ! -f .env ]; then cp .env.example .env; echo "Created .env from .env.example"; fi

up:
	$(COMPOSE) up -d postgres
	@echo "Waiting for postgres..."
	@for i in 1 2 3 4 5 6 7 8 9 10; do \
		$(COMPOSE) exec -T postgres pg_isready -U harbor -d harbor && break; \
		sleep 1; \
	done
	DATABASE_URL=postgres://harbor:harbor@127.0.0.1:5433/harbor $(PNPM) --filter @mcp-harbor/db migrate
	@echo "Postgres ready on 127.0.0.1:5433. Start gateway/web with: make gateway & make web"
	@echo "Or full stack: $(COMPOSE) --profile demo up --build -d"

gateway:
	DATABASE_URL=postgres://harbor:harbor@127.0.0.1:5433/harbor \
	HARBOR_LISTEN=127.0.0.1 \
	HARBOR_PORT=8080 \
	HARBOR_DEMO_BOOTSTRAP=true \
	HARBOR_MASTER_KEY_PATH=$(CURDIR)/secrets/master.key \
	HARBOR_ALLOWED_UPSTREAM_ORIGINS=http://127.0.0.1:8090,http://localhost:8090 \
	HARBOR_BOOTSTRAP_SERVERS='[{"slug":"echo","transport":"streamable-http","url":"http://127.0.0.1:8090/mcp","timeoutMs":30000},{"slug":"calculator","transport":"streamable-http","url":"http://127.0.0.1:8090/calculator/mcp","timeoutMs":30000}]' \
	$(PNPM) --filter @mcp-harbor/gateway dev

web:
	$(PNPM) --filter @mcp-harbor/web dev

fixtures:
	$(COMPOSE) --profile fixtures up -d --build fixtures
	@echo "Fixtures at http://127.0.0.1:8090"

demo:
	$(COMPOSE) --profile demo up -d --build postgres fixtures
	@for i in 1 2 3 4 5 6 7 8 9 10 11 12; do \
		$(COMPOSE) exec -T postgres pg_isready -U harbor -d harbor && break; \
		sleep 1; \
	done
	DATABASE_URL=postgres://harbor:harbor@127.0.0.1:5433/harbor $(PNPM) --filter @mcp-harbor/db migrate || true
	@echo ""
	@echo "Demo fixtures (labeled synthetic data):"
	@echo "  echo        http://127.0.0.1:8090/mcp"
	@echo "  calculator  http://127.0.0.1:8090/calculator/mcp"
	@echo "  slow        http://127.0.0.1:8090/slow/mcp"
	@echo "  flaky       http://127.0.0.1:8090/flaky/mcp"
	@echo ""
	@echo "Start gateway: make gateway"
	@echo "Start web:     make web"

down:
	$(COMPOSE) --profile demo --profile fixtures down

migrate:
	DATABASE_URL=postgres://harbor:harbor@127.0.0.1:5433/harbor $(PNPM) --filter @mcp-harbor/db migrate

test:
	$(PNPM) test
	$(PNPM) typecheck

test-e2e:
	$(PNPM) exec playwright test

lint:
	$(PNPM) lint

typecheck:
	$(PNPM) typecheck

format:
	$(PNPM) format

logs:
	$(COMPOSE) logs -f --tail=200

backup-smoke:
	DATABASE_URL=postgres://harbor:harbor@127.0.0.1:5433/harbor $(PNPM) exec node scripts/backup-restore-smoke.mjs

load-report:
	$(PNPM) exec node scripts/load-report.mjs

screenshots:
	$(PNPM) exec node scripts/capture-screenshots.mjs

release-docs: backup-smoke load-report
	@echo "Docs/scripts ready. Capture UI with: make screenshots (web+gateway up)"
