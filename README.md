# MCP Harbor

**One gateway. Complete visibility.**

Self-hosted MCP gateway and observability platform. Harbor sits between AI clients and upstream MCP servers — aggregating tools, routing calls, enforcing policies, and capturing local telemetry. No mandatory cloud accounts, paid APIs, hosted databases, or LLM dependencies.

![Harbor identity](docs/architecture/harbor-identity.svg)

## Status

Milestone 2 — **Protocol core** is complete (local `/mcp` gateway over fixtures). Auth/policy is Milestone 3 — keep Harbor loopback-only. See [`IMPLEMENTATION.md`](./IMPLEMENTATION.md) and [`SPEC.md`](./SPEC.md).

## Quickstart (local)

```bash
make init          # install deps, create local master key
make up            # start Postgres + run migrations
make demo          # start labeled fixture MCP servers
make gateway       # terminal 1 — gateway on :8080
make web           # terminal 2 — UI on :3000
```

- Dashboard / landing: http://127.0.0.1:3000  
- Gateway health: http://127.0.0.1:8080/healthz  
- Fixtures: http://127.0.0.1:8090/healthz  

```bash
make test
make down
```

## Architecture (MVP)

```text
AI client ──MCP Streamable HTTP──▶ Gateway
                                     │
Next.js UI ──REST/SSE──────────────▶ Control plane ──▶ PostgreSQL
                                     │
                              Tool registry / policy
                                     │
                        ┌────────────┴────────────┐
                        ▼                         ▼
                 HTTP MCP fixture           Trusted stdio
```

## Independence

- Core install, tests, and demo run offline after dependencies/images are present.
- Fixture servers use synthetic labeled data only.
- Payload capture is off by default (wired in later milestones).
- No remote fonts, analytics, or phone-home behavior.

## Repository layout

```text
apps/gateway   Fastify data + control plane
apps/web       Next.js UI (landing now; full dashboard in M5)
packages/*     contracts, config, db, test-utils
fixtures/*     echo, calculator, slow, flaky + runner
tests/*        integration / e2e / protocol / load (later)
docs/*         architecture, security, operations
```

## License

Apache-2.0 — see [`LICENSE`](./LICENSE).
