# Implementation

Source of truth: `SPEC.md`.

| Milestone            | Status      |
| -------------------- | ----------- |
| 1 Foundation         | Done        |
| 2 Protocol core      | Done        |
| 3 Control / security | Done        |
| 4 Telemetry          | Done        |
| 5 Dashboard          | Not started |
| 6 Release            | Not started |

## Milestone 4

- Terminal tool-call events (success/denied/invalid/timeout/cancelled/upstream/tool_error)
- Bounded in-memory queue (10k) with batch flush; drop counter + degradation flag
- Retention sweep from config `telemetry.retentionDays`
- Traffic + metrics APIs (`/traffic`, `/metrics/overview|timeseries|tools`)
- Authenticated SSE `/events` (invalidate + heartbeat)
- Periodic upstream health checks; `/servers/:id/health`
- Playground calls reuse the same router/policy path (`source: playground`)

### Tests

`pnpm test` — store/queue unit tests + fixture integration for success/denied latency and degradation.

Gate: real calls appear with correct outcomes and latency; queue saturation increments dropped counter.

### Manual

```bash
make demo && make gateway
# MCP client → call tools
# Operator session → GET /api/v1/traffic and /api/v1/metrics/overview
```

### Notes / limits

- Telemetry store is in-process (best-effort; not durable compliance audit)
- Payload capture remains off by default (no capture path yet beyond flag)
- Dashboard UI for these APIs is Milestone 5

## Milestone 3

- Operator login/logout/me (Argon2id, HttpOnly session cookie, CSRF on mutations, login throttle)
- Client keys (create once, hashed at rest, Bearer on `/mcp`)
- Default-deny policies; deny overrides allow; enforced on list + call
- Denied calls do **not** acquire upstream connections
- Server create + discover; stdio command allowlist; upstream URL allowlist/SSRF checks
- AES-256-GCM secret storage (master key file)
- Audit log (safe metadata only)
- Session ownership bound to client key; revoke key closes sessions
