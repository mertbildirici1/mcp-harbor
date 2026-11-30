# MCP Harbor — Implementation Progress

Source of truth: `SPEC.md`. A feature is not done until its acceptance tests pass.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| 1. Foundation | Complete | Monorepo, Compose, migrations, health, fixtures, landing UI |
| 2. Protocol core | Complete | Downstream `/mcp`, HTTP+stdio upstreams, discovery, aliases, routing |
| 3. Control and security | Not started | Auth/keys/policies deferred; `/mcp` is local-only open in M2 |
| 4. Telemetry | Not started | |
| 5. Dashboard | Not started | Placeholder shell only |
| 6. Release | Not started | |
| 7. Post-MVP | Deferred | |

## Milestone 1 checklist

- [x] Repository layout, tooling, CI, Compose, migrations, health, fixtures, landing UI
- [x] Gate: unit/typecheck/lint; migrate; health; fixture initialize

## Milestone 2 checklist

- [x] Upstream MCP client connection management (per session/server, lazy init)
- [x] Streamable HTTP upstream transport
- [x] Trusted stdio upstream transport (stderr drained, no shell)
- [x] Downstream Streamable HTTP `/mcp` (initialize, tools/list, tools/call, sessions)
- [x] Automatic discovery with pagination until completion
- [x] Stable tool aliases + collision/length handling (`slug_normalized`, hash suffix)
- [x] Registry snapshot replace + stale marking on partial failure
- [x] Tool call routing by persisted alias → original upstream name
- [x] Session lifecycle (create, idle expiry, DELETE, shutdown cleanup)
- [x] Concurrent call limits (global + per server)
- [x] Timeout / cancellation / sanitized error propagation
- [x] Graceful shutdown closing sessions + upstreams
- [x] Unit + integration tests with local fixtures only
- [x] Real MCP client E2E: two+ fixtures through one Harbor endpoint
- [x] Local-only default bind (`127.0.0.1`); no production auth yet (M3)

## Test results (Milestone 2)

```text
pnpm test
  Test Files  9 passed
  Tests       21 passed
```

Covered: successful multi-fixture routing, duplicate original names via namespacing, concurrent calls, unknown tools, slow upstream timeout, cancellation via AbortSignal, stdio upstream, disconnected/missing tool errors.

Also run: `pnpm lint`, `pnpm typecheck`, `pnpm --filter @mcp-harbor/gateway build`, `pnpm --filter @mcp-harbor/web build`.

## Architectural decisions

- Gateway uses official `@modelcontextprotocol/sdk@1.22.0` `Server` + `StreamableHTTPServerTransport` downstream; `Client` + Streamable HTTP / stdio transports upstream.
- Tools are listed/called through custom handlers over a registry snapshot (not static `registerTool` at boot), so discovery refresh does not require process restart.
- Aliases are opaque lookup keys; routing never parses aliases by splitting on `_`.
- M2 intentionally leaves `/mcp` unauthenticated for local development. **Do not expose publicly** until Milestone 3.
- CI builds workspace packages before typecheck so TypeScript can resolve `@mcp-harbor/*` dist outputs.
- SDK `Transport.sessionId` typing vs `exactOptionalPropertyTypes` requires a narrow cast when connecting upstream HTTP/stdio transports (documented discrepancy; protocol behavior unchanged).

## Known limitations

- No operator auth, client keys, or default-deny policy (Milestone 3).
- No traffic telemetry persistence (Milestone 4).
- Dashboard is still a placeholder (Milestone 5).
- Discovery refresh is on startup / `POST /api/v1/discover`; periodic + list_changed push notifications are partial (capability advertised; proactive notify not yet wired).
- Stdio allowlisting/templates are minimal; full template lockdown arrives with M3 security work.
- Payload capture / redaction not implemented.

## Manual test (local)

```bash
make init
make up
make demo          # fixtures on :8090
make gateway       # Harbor on :8080 with echo + calculator bootstrap
```

Then with any MCP Streamable HTTP client pointed at `http://127.0.0.1:8080/mcp`:

1. Initialize / list tools — expect `echo_*` and `calculator_*` aliases.
2. Call `echo_echo_text` with `{ "text": "hi" }`.
3. Call `calculator_add` with `{ "a": 2, "b": 3 }` → `5`.
4. `POST http://127.0.0.1:8080/api/v1/discover` to refresh.
5. `GET http://127.0.0.1:8080/api/v1/tools` to inspect registry.

## Commands

```bash
make init
make up
make demo
make gateway
make web
make test
make down
```
