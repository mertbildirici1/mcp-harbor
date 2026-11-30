# Implementation

Source of truth: `SPEC.md`.

| Milestone | Status |
|---|---|
| 1 Foundation | Done |
| 2 Protocol core | Done |
| 3 Control / security | Not started |
| 4 Telemetry | Not started |
| 5 Dashboard | Not started |
| 6 Release | Not started |

## Milestone 2

Downstream `/mcp` (Streamable HTTP), HTTP + stdio upstreams, discovery + pagination, stable aliases, routing, sessions, concurrency limits, timeouts/cancel, shutdown cleanup.

Tests: `pnpm test` — 21 passed (includes real MCP client hitting two fixtures through Harbor).

### Notes

- SDK: `@modelcontextprotocol/sdk@1.22.0`
- Aliases are opaque keys (`slug_tool`); don’t parse them
- `/mcp` is open on loopback for local use — **do not expose** until M3
- CI builds packages before typecheck

### Missing (later)

Auth, keys, policy, telemetry UI, real dashboard.

### Manual check

```bash
make demo && make gateway
# client → http://127.0.0.1:8080/mcp
# echo_echo_text / calculator_add
```
