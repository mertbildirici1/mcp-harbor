# MCP Harbor

**Self-hosted MCP gateway** — one endpoint in front of many MCP servers, with policy controls and live traffic visibility.

Built for developers who want to run everything on their own machine. No cloud account. No LLM dependency. No fabricated metrics.

[![CI](https://github.com/mertbildirici1/mcp-harbor/actions/workflows/ci.yml/badge.svg)](https://github.com/mertbildirici1/mcp-harbor/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/mertbildirici1/mcp-harbor)](https://github.com/mertbildirici1/mcp-harbor/releases)

---

## Why Harbor

MCP clients often need several upstream servers. Harbor sits in the middle:

- **Aggregate** HTTP and trusted stdio MCP servers behind a single `/mcp` URL
- **Authorize** with scoped client keys and default-deny policies
- **Observe** real tool calls, latency, denials, and upstream health in a local dashboard

```text
MCP client  ── Bearer key ──►  Harbor  ──►  upstream MCP servers
Browser     ── local UI   ──►  Harbor management API
```

---

## Quick start

**Requirements:** Node.js 22+, pnpm 9.15, Docker

```bash
git clone https://github.com/mertbildirici1/mcp-harbor.git
cd mcp-harbor
./scripts/demo.sh      # Postgres + labeled fixture servers
make gateway           # terminal 1 — prints a demo client key once
make web               # terminal 2
```

| Surface      | URL                                                                |
| ------------ | ------------------------------------------------------------------ |
| Dashboard    | [http://127.0.0.1:3000/dashboard](http://127.0.0.1:3000/dashboard) |
| MCP endpoint | `http://127.0.0.1:8080/mcp`                                        |
| Health       | [http://127.0.0.1:8080/healthz](http://127.0.0.1:8080/healthz)     |

On the default loopback bind, the **dashboard opens without a password** (local open UI). MCP clients still require a Bearer key.

```json
{
  "mcpServers": {
    "harbor": {
      "url": "http://127.0.0.1:8080/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_HARBOR_KEY"
      }
    }
  }
}
```

Copy the key printed by `make gateway`, or create one under **Policies** in the UI.

---

## Product tour

| Landing                                     | Overview                                      | Traffic                                     |
| ------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| ![Landing](docs/screenshots/01-landing.png) | ![Overview](docs/screenshots/02-overview.png) | ![Traffic](docs/screenshots/05-traffic.png) |

Full set: [`docs/screenshots/`](./docs/screenshots/).

---

## Features

| Area            | Included                                                                       |
| --------------- | ------------------------------------------------------------------------------ |
| Protocol        | Streamable HTTP downstream; HTTP + allowlisted stdio upstreams (MCP SDK 1.22)  |
| Access control  | Client keys, default-deny policies, deny-overrides-allow                       |
| Operations UI   | Overview, Servers, Tools, Traffic, Policies, Playground, Settings              |
| Telemetry       | Terminal call events, metrics, SSE refresh, upstream health checks             |
| Safety defaults | Loopback bind, SSRF allowlists, encrypted secrets at rest, payload capture off |

---

## Security model

Harbor is a **privileged local intermediary**, not a sandbox.

- **Local open UI** (default): browser on loopback can use the dashboard without a password. Disable with `HARBOR_LOCAL_OPEN_UI=false` when exposing beyond your machine.
- **MCP access** always uses Bearer client keys and policies.
- Upstream URLs and stdio commands are allowlisted.
- See [`SECURITY.md`](./SECURITY.md) for disclosure and threat-model notes.

Harbor does **not** publish itself to the internet. Binding past loopback, TLS, and hardening are operator responsibilities.

---

## Repository layout

```text
apps/gateway     MCP gateway + management API
apps/web         Landing page + operator dashboard
packages/        Shared config, contracts, database migrations
fixtures/        Deterministic local MCP servers for demos and tests
tests/           Unit, integration, and Playwright journeys
docs/            Architecture, operations, screenshots, performance
```

---

## Development

```bash
make init          # install + secrets + .env
make up            # Postgres
make test          # unit + integration
pnpm typecheck && pnpm lint
pnpm test:e2e      # optional; requires gateway + web
```

Configuration reference: [`docs/configuration/`](./docs/configuration/)  
Backup / restore: [`docs/operations/`](./docs/operations/)  
Architecture: [`docs/architecture/`](./docs/architecture/)

---

## Status and limitations

Current release: **v0.1.0** (local MVP).

- Single-operator, single-replica design
- Some security and telemetry state is still in-process
- Clients that cannot send Bearer headers are unsupported
- “MCP Harbor” is a working name, not a cleared trademark

Roadmap after MVP: durable sync, rate limits, circuit breakers, OAuth, OpenTelemetry — see [`SPEC.md`](./SPEC.md).

---

## Contributing

Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md). Behavior changes should include tests; [`SPEC.md`](./SPEC.md) is the source of truth.

## License

Apache License 2.0 — see [`LICENSE`](./LICENSE).
