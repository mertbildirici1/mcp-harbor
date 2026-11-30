# MCP Harbor

Self-hosted MCP gateway. One endpoint in front of multiple MCP servers — tool discovery, routing, later policy and local telemetry.

Works offline. No cloud, API keys, or LLM required.

## Status

Milestone 2 done: local `/mcp` routing over fixtures (HTTP + stdio).

**Not production-ready** — no auth yet (Milestone 3). Bind to loopback only.

Progress: [`IMPLEMENTATION.md`](./IMPLEMENTATION.md) · Spec: [`SPEC.md`](./SPEC.md)

## Run locally

```bash
make init
make up      # Postgres on 127.0.0.1:5433
make demo    # fixtures on :8090
make gateway # Harbor on :8080
make test
```

| | |
|---|---|
| MCP | `http://127.0.0.1:8080/mcp` |
| Health | `http://127.0.0.1:8080/healthz` |
| UI | `http://127.0.0.1:3000` (`make web`) |

`make gateway` boots echo + calculator fixtures. List tools, then try `echo_echo_text` / `calculator_add`.

## Layout

```text
apps/gateway   Fastify gateway + MCP data plane
apps/web       Next.js UI (landing; dashboard later)
packages/*     shared contracts / config / db
fixtures/*     echo, calculator, slow, flaky
tests/*        unit + integration
```

## License

Apache-2.0
