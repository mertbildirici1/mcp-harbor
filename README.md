# MCP Harbor

Self-hosted **MCP gateway**: one authenticated endpoint in front of many MCP servers, plus a local dashboard for policy and traffic.

No cloud. No LLM. Runs on your machine.

[![CI](https://github.com/mertbildirici1/mcp-harbor/actions/workflows/ci.yml/badge.svg)](https://github.com/mertbildirici1/mcp-harbor/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/mertbildirici1/mcp-harbor)](https://github.com/mertbildirici1/mcp-harbor/releases)

```text
MCP client ──Bearer──► Harbor ──► upstream MCP servers
Browser   ──UI──────► Harbor (policies, traffic, playground)
```

## Quick start

Needs Node 22+, pnpm 9.15, Docker.

```bash
git clone https://github.com/mertbildirici1/mcp-harbor.git
cd mcp-harbor
./scripts/demo.sh
make gateway    # terminal 1 — prints a client key once
make web        # terminal 2
```

| | |
| --- | --- |
| Dashboard | http://127.0.0.1:3000/dashboard |
| MCP | `http://127.0.0.1:8080/mcp` |

The dashboard opens on loopback **without a password**. MCP clients still need a Bearer key (printed by `make gateway`, or create one in **Policies**).

```json
{
  "mcpServers": {
    "harbor": {
      "url": "http://127.0.0.1:8080/mcp",
      "headers": { "Authorization": "Bearer YOUR_HARBOR_KEY" }
    }
  }
}
```

![Overview](docs/screenshots/02-overview.png)

More screenshots: [`docs/screenshots/`](./docs/screenshots/)

## What you get

- Aggregate HTTP / allowlisted stdio MCP servers behind `/mcp`
- Default-deny client keys and policies
- Live traffic, metrics, health, and a playground that uses the real router
- Loopback-first defaults, SSRF allowlists, encrypted secrets, payload capture off

Not a sandbox. Not multi-tenant. Not hosted SaaS — you run it. Details: [`SECURITY.md`](./SECURITY.md)

## Develop

```bash
make init && make up && make test
```

Docs: [architecture](./docs/architecture/) · [configuration](./docs/configuration/) · [operations](./docs/operations/) · [SPEC](./SPEC.md) · [contributing](./CONTRIBUTING.md)

**v0.1.0** · Apache-2.0 · working name, not a cleared trademark
