# MCP Harbor

Self-hosted **MCP gateway and observability** for local / own-infrastructure use.

One authenticated endpoint in front of multiple MCP servers. Aggregate tools, enforce
default-deny policies, and inspect real traffic — offline, with no cloud or LLM required.

> **Working name.** “MCP Harbor” is not a cleared trademark. Apache-2.0 license.

## Will this put Harbor on the internet?

**No.** A Milestone 6 release tags the repo and documents how to run it. By default the
gateway and UI bind to **127.0.0.1**. Nothing is publicly deployed unless **you** publish
ports or host it yourself (TLS reverse proxy + hardening required — see [`SECURITY.md`](./SECURITY.md)).

## Status

**v0.1.0 — Milestone 6 (release packaging).**

Milestones 1–5 are implemented: foundation, protocol core, control plane, telemetry, dashboard.

## Quickstart (offline demo)

```bash
git clone https://github.com/mertbildirici1/mcp-harbor.git
cd mcp-harbor
./scripts/demo.sh          # or: make init && make demo
make gateway               # terminal 1 — prints demo client key once
make web                   # terminal 2 — http://127.0.0.1:3000/login
```

|            |                                      |
| ---------- | ------------------------------------ |
| UI / login | `http://127.0.0.1:3000/login`        |
| MCP        | `http://127.0.0.1:8080/mcp`          |
| Auth       | `Authorization: Bearer <client-key>` |
| Health     | `http://127.0.0.1:8080/healthz`      |

Demo operator (only when `HARBOR_DEMO_BOOTSTRAP=true`): `admin` / `harbor-dev-change-me` — **change it**.

```bash
make test                  # unit + integration
pnpm test:e2e              # optional Playwright journey (stack must be up)
```

## Screenshots

Captured from the real local UI (empty metrics until you make calls):

| Landing                                     | Overview                                      | Traffic                                     |
| ------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| ![Landing](docs/screenshots/01-landing.png) | ![Overview](docs/screenshots/02-overview.png) | ![Traffic](docs/screenshots/05-traffic.png) |

More under [`docs/screenshots/`](./docs/screenshots/). Regenerate with `pnpm exec node scripts/capture-screenshots.mjs`.

## Architecture

```text
MCP client --Bearer--> Harbor /mcp --> policy + route --> upstream MCP / fixtures
Browser    --cookie--> Web UI -------> /api/* proxy ----^
```

Details: [`docs/architecture/`](./docs/architecture/).

## Supported MCP capabilities

| Capability                        | Status                       |
| --------------------------------- | ---------------------------- |
| Downstream Streamable HTTP `/mcp` | Supported (SDK 1.22)         |
| Upstream Streamable HTTP          | Supported (origin allowlist) |
| Upstream stdio                    | Allowlisted templates only   |
| `tools/list`, `tools/call`        | Supported                    |
| Bearer client keys                | Required                     |
| OAuth / token passthrough         | Not supported                |
| Sampling / elicitation / etc.     | Not advertised               |

## Security model

- Loopback by default; default-deny policies; CSRF on operator mutations
- Encrypted upstream secrets (AES-GCM); payload capture **off** by default
- SSRF allowlists; stdio is not a sandbox

Threat model & disclosure: [`SECURITY.md`](./SECURITY.md).

## Configuration & operations

- Env / allowlists: [`docs/configuration/`](./docs/configuration/)
- Backup / restore / upgrades: [`docs/operations/`](./docs/operations/)
- Load methodology: [`docs/performance/`](./docs/performance/)

```bash
# Postgres dump + master key (separate!)
docker compose exec -T postgres pg_dump -U harbor harbor > backup.sql
cp secrets/master.key secrets/master.key.backup
```

## Docker images

Compose builds local images via `docker/Dockerfile.{gateway,web,fixtures}`:

```bash
docker compose --profile demo up --build -d
```

Published release tag: **`v0.1.0`** (source + notes on GitHub Releases). Pin Compose/image tags to that commit for reproducible deploys.

## Known limitations

- Single-operator / single-replica MVP — not multi-tenant
- Some security + telemetry state is still in-process (best-effort telemetry)
- Payload redaction is not a guarantee if capture is enabled
- Clients without Bearer header support are unsupported
- Name/trademark availability not cleared

## Troubleshooting

| Symptom                 | Check                                                                       |
| ----------------------- | --------------------------------------------------------------------------- |
| UI 401 loops            | Gateway up? Demo bootstrap? Cookies on `127.0.0.1` not `localhost` mismatch |
| MCP 401                 | Bearer key present / not revoked; policy allows the tool                    |
| Discover / SSRF errors  | URL in `HARBOR_ALLOWED_UPSTREAM_ORIGINS`                                    |
| Empty dashboard metrics | Make real calls (Playground or MCP); no fake data                           |
| `/readyz` fail          | Postgres reachable (`make up`)                                              |

## Layout

```text
apps/gateway   Fastify MCP gateway
apps/web       Next.js landing + dashboard
packages/*     config, contracts, db, test-utils
fixtures/*     echo / calculator / slow / flaky
tests/*        unit, integration, e2e
docs/*         architecture, security, ops, screenshots, performance
```

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). Source of truth: [`SPEC.md`](./SPEC.md). Progress: [`IMPLEMENTATION.md`](./IMPLEMENTATION.md).

## License

[Apache-2.0](./LICENSE)
