# Contributing

## Prerequisites

- Node.js 22+
- pnpm 9.15 (via Corepack)
- Docker (Postgres + optional fixtures)

## Setup

```bash
make init
make up
make demo
pnpm test
pnpm typecheck
pnpm lint
```

## Workflow

1. Read [`SPEC.md`](./SPEC.md) — it is the source of truth.
2. Update [`IMPLEMENTATION.md`](./IMPLEMENTATION.md) when completing a milestone slice.
3. Keep changes local-first: no paid services, no phone-home, no fabricated metrics.
4. Add tests with behavior changes (unit and/or `tests/integration`).
5. Do not commit secrets, master keys, or live client keys.

## Dashboard / E2E

```bash
make gateway & make web
pnpm exec playwright install chromium   # once
pnpm test:e2e
```

## License

Contributions are under Apache-2.0 (see [`LICENSE`](./LICENSE)).
