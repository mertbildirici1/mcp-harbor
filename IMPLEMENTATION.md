# MCP Harbor — Implementation Progress

Source of truth: `SPEC.md`. A feature is not done until its acceptance tests pass.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| 1. Foundation | Complete | Monorepo, Compose, migrations, health, fixtures, landing UI |
| 2. Protocol core | Not started | |
| 3. Control and security | Not started | |
| 4. Telemetry | Not started | |
| 5. Dashboard | Not started | Placeholder shell only |
| 6. Release | Not started | |
| 7. Post-MVP | Deferred | |

## Milestone 1 checklist

- [x] Repository layout (`apps/`, `packages/`, `fixtures/`, `tests/`, `docs/`)
- [x] pnpm workspaces + strict TypeScript base config
- [x] ESLint + Prettier
- [x] Vitest unit tests
- [x] GitHub Actions CI
- [x] Docker Compose (postgres, gateway, web, fixtures profile)
- [x] Drizzle schema + foundation migration
- [x] Gateway `/healthz` and `/readyz`
- [x] Fixture servers: echo, calculator, slow, flaky (HTTP + stdio entrypoints)
- [x] Combined fixtures runner on `:8090`
- [x] Polished landing page (navy/teal Harbor identity, local fonts)
- [x] `Makefile` (`init`, `up`, `demo`, `test`, `down`)
- [x] `.env.example`, `LICENSE` (Apache-2.0), `SPEC.md`
- [x] Gate: unit/typecheck/lint pass; migrate applies; `/healthz`+`/readyz` ok; fixtures initialize over Streamable HTTP

## Discrepancies / decisions

- Fixtures use `@modelcontextprotocol/sdk@1.22.0` (Streamable HTTP examples). MCP SDK v2 exists as separate client/server packages; revisit when implementing protocol core.
- Postgres is published on `127.0.0.1:5433` (avoids clashing with other local Postgres). Remove publish for locked-down deployments.
- Dashboard pages beyond a placeholder shell are Milestone 5.

## Commands

```bash
make init
make up
make demo
make test
make down
```
