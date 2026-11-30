# MCP Harbor

Self-hosted MCP gateway. One endpoint in front of multiple MCP servers.

Works offline. No cloud or LLM required.

## Status

Milestone 5: operator dashboard (overview, servers, tools, traffic, policies, playground, settings) on real APIs.

Still loopback-only for normal use. See [`IMPLEMENTATION.md`](./IMPLEMENTATION.md).

## Run

```bash
make init
make up
make demo
make gateway   # prints a demo client key once
make test
```

|        |                                      |
| ------ | ------------------------------------ |
| MCP    | `http://127.0.0.1:8080/mcp`          |
| Auth   | `Authorization: Bearer <client-key>` |
| Health | `http://127.0.0.1:8080/healthz`      |
| UI     | `http://127.0.0.1:3000` (`make web`) |
| Login  | `http://127.0.0.1:3000/login`        |

Demo operator (when `HARBOR_DEMO_BOOTSTRAP=true`): `admin` / `harbor-dev-change-me`.

## Layout

```text
apps/gateway   Fastify gateway
apps/web       Next.js UI (landing)
packages/*     shared libs
fixtures/*     local MCP fixtures
tests/*        unit + integration
```

## License

Apache-2.0
