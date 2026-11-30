# Implementation

Source of truth: `SPEC.md`.

| Milestone            | Status      |
| -------------------- | ----------- |
| 1 Foundation         | Done        |
| 2 Protocol core      | Done        |
| 3 Control / security | Done        |
| 4 Telemetry          | Done        |
| 5 Dashboard          | Done        |
| 6 Release            | Not started |

## Milestone 5

- Operator login + dashboard shell (sidebar, time range, live SSE, telemetry degradation banner)
- Pages: Overview, Servers, Tools, Traffic, Policies/Keys, Playground, Settings
- Same-origin `/api/*` rewrite proxy to gateway (`HARBOR_GATEWAY_URL`)
- Real metrics/traffic only — empty states use em dashes / explicit empty copy
- Playground confirms before invoke; uses selected client-key policy identity
- Playwright journey under `tests/e2e` (`pnpm test:e2e` with demo stack running)

### Tests

`pnpm test` — unit/integration including web format helpers.  
`pnpm test:e2e` — login → overview → playground → traffic (requires `make demo`, gateway, web).

Gate: operator can complete the fixture journey in the UI against real APIs.

### Manual

```bash
make demo && make gateway & make web
# http://127.0.0.1:3000/login  admin / harbor-dev-change-me
```

### Notes / limits

- Payload capture UI is read-only (capture still off by default)
- Server soft-delete / full detail tabs are thinner than SPEC; discover + health covered
- Playwright is not yet in CI (needs live gateway/web); run locally for the M5 gate

## Milestone 4

- Terminal tool-call events (success/denied/invalid/timeout/cancelled/upstream/tool_error)
- Bounded in-memory queue (10k) with batch flush; drop counter + degradation flag
- Retention sweep from config `telemetry.retentionDays`
- Traffic + metrics APIs (`/traffic`, `/metrics/overview|timeseries|tools`)
- Authenticated SSE `/events` (invalidate + heartbeat)
- Periodic upstream health checks; `/servers/:id/health`
- Playground calls reuse the same router/policy path (`source: playground`)
