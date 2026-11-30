# MCP Harbor — Product & Engineering Specification

**Status:** implementation-ready proposal · **License:** Apache-2.0 (proposed) · **Target:** self-hosted, single-operator MVP

> One gateway. Complete visibility.

## 1. Instructions for the implementation agent

Build a functioning open-source MCP gateway and observability platform, not a static dashboard. Treat this document as the source of truth. Implement in the ordered milestones below, run tests after each milestone, and maintain a checklist in `IMPLEMENTATION.md`. Do not claim a feature works until its acceptance tests pass. Use current stable dependencies, pin them in the lockfile, and consult the official MCP specification and SDK documentation for the negotiated protocol versions. Where SDK behavior differs from this proposal, document the discrepancy and preserve protocol correctness. Do not invent SDK methods. Do not introduce paid services, hosted databases, external analytics, mandatory cloud accounts, or LLM APIs. Do not deploy publicly without explicit operator configuration. Keep all sample data clearly labeled. Never commit credentials.

## 2. Product goals and constraints

Harbor sits between AI clients and upstream MCP servers. It aggregates tools, routes calls, enforces policies, and captures telemetry. Users configure one endpoint instead of many. The web UI provides management, debugging and performance analysis. Target users are individual developers and small engineering teams running MCP locally or on their own infrastructure.

### Independence requirement

- All core functions must work offline after dependencies and container images have been installed.
- No API keys, third-party data subscriptions, OAuth applications, hosted accounts, or LLM calls are required to install, test or demonstrate Harbor.
- External MCP integrations are optional and user-provided; Harbor does not supply or resell their data or credentials.
- Provide local fixture servers for every demonstration and automated integration test. CI must not depend on live external MCP endpoints.
- Runtime telemetry stays local; no phone-home behavior, remote fonts, CDN assets or analytics scripts.
- Docker, package registries and open-source dependencies are build-time supply-chain dependencies, not mandatory runtime services. Document offline image export/import.

### Non-goals

No hosted SaaS, billing, marketplace, autonomous agent, model inference, semantic tool routing, arbitrary API-to-MCP generation, or enterprise identity federation in MVP. No promise of transparent support for every MCP capability. Do not silently advertise unsupported features. Multi-tenancy is deferred; one installation is one trust domain.

## 3. Scope and acceptance

MVP: local installation; operator authentication; server registration; Streamable HTTP and trusted stdio upstreams; downstream Streamable HTTP; tool discovery, stable namespacing, tool calls; server health; scoped client keys; tool allow/deny; traffic metadata; dashboard; playground; optional redacted payload capture; demo fixtures; backup and restore documentation. Rate limiting and circuit breakers follow once basic routing is stable. Caching and replay are optional later features, not launch blockers.

Success: a developer can start Harbor, register two local fixtures, connect a real MCP client, discover both sets of tools, invoke them, see the resulting traffic and latency, disable a tool, and observe a denied call — without internet access or external credentials. A fresh install should take under five minutes excluding image downloads. No fabricated metrics in normal mode.

## 4. Architecture

```mermaid
flowchart TD
  C[AI client] -->|MCP Streamable HTTP| G[Gateway / data plane]
  UI[Next.js dashboard] -->|Management REST + SSE| A[Control plane API]
  A --> DB[(PostgreSQL)]
  G --> P[Authentication and policy]
  P --> R[Tool registry and router]
  R --> H[HTTP MCP server]
  R --> S[Trusted stdio MCP process]
  G --> Q[Bounded telemetry buffer]
  Q --> DB
  A --> G
  G -. optional later .-> REDIS[(Redis)]
```

Start with a modular Fastify backend containing both planes in one process, but separate modules and routes. PostgreSQL is the only required stateful service. Next.js is the UI. Redis is an optional later dependency for distributed rate limiting and shared ephemeral state. Avoid Kafka, Kubernetes and separate microservices until measurements justify them. The data plane must not wait for dashboard queries or payload persistence. The control plane writes configuration transactionally; the gateway loads versioned snapshots and refreshes after changes. In MVP, one gateway replica owns MCP sessions and stdio processes. Do not claim horizontal scalability without session routing and process ownership design.

### Stack

TypeScript strict mode, current Node LTS, pnpm workspaces, Fastify, official TypeScript MCP SDK, Zod, PostgreSQL with SQL migrations and Drizzle or equivalent typed query layer, Next.js App Router, Tailwind, shadcn/ui, Recharts, Vitest, Playwright, Docker Compose. Use structured JSON logs and OpenTelemetry-compatible trace identifiers. No mandatory external collector. Prefer standard libraries over custom protocol implementations.

### Repository layout

```text
mcp-harbor/
  apps/gateway/src/{mcp,registry,policy,auth,telemetry,management,health}/
  apps/web/{app,components,lib}/
  packages/{contracts,db,config,test-utils}/
  fixtures/{echo,calculator,slow,flaky}/
  tests/{integration,e2e,protocol,load}/
  docs/{architecture,security,configuration,operations}/
  docker-compose.yml
  .env.example
  README.md
  SPEC.md
  IMPLEMENTATION.md
  LICENSE
```

## 5. MCP protocol contract

Use SDK transports and negotiated protocol versions; support the documented Streamable HTTP lifecycle, not a custom REST imitation. Downstream endpoint `/mcp` accepts the protocol-defined HTTP methods and content types. Implement initialization, capability negotiation, initialized notification, ping, tools/list and tools/call. Handle JSON-RPC IDs (including strings), notifications without responses, protocol errors, session IDs, cancellation and timeouts as supported by negotiated version. Validate Origin according to MCP transport requirements; bind to loopback by default. Follow the SDK for SSE framing, session termination and protocol version headers. Legacy HTTP+SSE is deferred. Do not advertise prompts, resources, sampling, roots, elicitation, tasks or other capabilities until implemented end-to-end. Reject unsupported requests with appropriate protocol errors. Preserve structured tool results, content arrays, output schemas and `isError`; distinguish transport/protocol errors from tool-level errors. Preserve upstream annotations as hints, never as trusted authorization evidence.

### Sessions and connection ownership

Authenticate every downstream HTTP request, bind sessions to the authenticated principal, reject mismatched session ownership. Generate unpredictable session identifiers. Expire idle sessions (default 30 minutes), close on shutdown, cap active sessions. Use one upstream SDK client per downstream session/server pair initially; lazy initialize on first use. Do not share upstream state across principals. Discovery uses a separate short-lived management connection; document that tool lists can be identity-dependent and MVP supports static operator-configured upstream credentials only. No implicit forwarding of downstream bearer tokens. Upstream OAuth and per-user credential delegation are deferred. Session-local discovery must not expose tools outside the configured registry and policy. For stdio, launch a process per upstream connection with limits, drain stderr separately, keep stdout protocol-only, terminate on close, and avoid shell execution.

### Registry and naming

Register servers with immutable unique slug `[a-z0-9_]+` (max 24). Generate deterministic tool aliases from slug and original name, with safe normalization and a hash suffix for collisions/length constraints. Persist mappings; never route by splitting arbitrary user strings. Respect negotiated/client-compatible naming limits; target ASCII aliases <=64 characters. Preserve original name and description for display. Validate schemas and limit schema size. Discovery paginates until completion with bounded pages and timeout. Refresh on operator request, periodic interval and upstream list-changed notification when supported. Atomically replace a successful snapshot; retain last-known snapshot on failure but mark stale. Removed tools become unavailable. Filter tools/list by principal policy; implement pagination and list-change notifications where advertised. Never expose disabled tools; enforce policy again on tools/call even if the client cached the list.

### Request flow

1. Receive authenticated MCP call; assign internal trace ID, capture monotonic start time.
2. Validate session, method, tool alias, argument size and schema. Reject unknown/disabled tools.
3. Evaluate policy using immutable config snapshot, client key scope, server and tool. Deny overrides allow.
4. Apply concurrency limit and optional rate limiter; acquire upstream connection.
5. Forward original tool name and arguments with mapped request ID; preserve cancellation and supported progress notifications with session-scoped token mapping. Never mix clients' progress events.
6. Await result with deadline; return protocol-correct response. Do not retry mutations or ambiguous outcomes automatically.
7. Emit bounded telemetry event in finally block; record outcome and duration without secrets. Release resources.

### Failure semantics

Use appropriate JSON-RPC errors for invalid requests and unsupported methods; tool execution failures use protocol-compatible tool error results when appropriate. Return sanitized messages and trace IDs, not stack traces. Distinguish denied, invalid, timeout, cancelled, upstream unavailable, tool error and success. Timeout does not prove an upstream action was cancelled; UI must say outcome may be unknown. Default call deadline 30s, configurable per server up to 300s. No automatic retries in MVP. Connection initialization may retry with bounded exponential backoff. Shutdown stops accepting calls, drains within grace period, then cancels and closes processes.

## 6. Data model

Use UUID primary keys, UTC timestamptz, explicit foreign keys and migrations. All configuration writes include audit events. Soft-delete servers to retain historical telemetry. Secrets never appear in normal query projections.

| Table | Important fields / constraints |
|---|---|
| operators | id, username unique, password_hash, created_at, disabled_at |
| operator_sessions | id, token_hash unique, operator_id FK, expires_at, revoked_at |
| client_keys | id, label, key_prefix, key_hash unique, created_at, expires_at, revoked_at, last_used_at |
| servers | id, slug unique immutable, display_name, transport, url nullable, command nullable, args JSONB, enabled, timeout_ms, config_version, deleted_at, timestamps |
| server_secrets | id, server_id FK, name, ciphertext, nonce, key_version; unique(server_id,name) |
| tools | id, server_id FK, original_name, alias unique, description, input_schema JSONB, output_schema JSONB nullable, annotations JSONB, schema_hash, enabled, discovered_at, removed_at; unique(server_id,original_name) |
| policies | id, name, client_key_id nullable, server_id nullable, tool_id nullable, effect allow/deny, enabled, timestamps |
| tool_calls | id, trace_id, client_key_id nullable, server_id nullable, tool_id nullable, alias_snapshot, source, outcome, started_at, duration_ms, upstream_ms nullable, request_bytes, response_bytes, error_code nullable, sanitized_error nullable, payload_captured, config_version |
| call_payloads | call_id PK/FK, redacted_arguments JSONB nullable, redacted_result JSONB nullable, expires_at, truncated |
| health_checks | id, server_id FK, checked_at, status, latency_ms, sanitized_error |
| audit_events | id, operator_id nullable, action, target_type, target_id, safe_metadata JSONB, created_at |
| settings | key PK, value JSONB, updated_at |

Indexes: calls(started_at DESC,id DESC), (server_id,started_at DESC), (tool_id,started_at DESC), (client_key_id,started_at DESC), (outcome,started_at DESC); health(server_id,checked_at DESC); audit(created_at DESC). Use keyset pagination on traffic. Default metadata retention 7 days, payload retention 24h, health retention 7 days; configurable with bounded cleanup batches. Retain audit 30 days by default. Keep historical aliases and labels sufficient to understand deleted servers. No raw secrets in audit or call records. Use migrations tested from clean DB and previous release.

## 7. Management API

Prefix `/api/v1`; JSON with Zod validation and generated OpenAPI docs. Management endpoints require operator session, not MCP client key. Consistent errors `{code,message,traceId}`; 400 validation, 401 authentication, 403 authorization, 404 missing, 409 conflict, 429 limit, 503 unavailable. Never echo secret fields. Mutations use CSRF protection for cookie authentication and version checks for conflicting edits. Default page size 50, maximum 200.

| Method | Path | Behavior |
|---|---|---|
| POST | /auth/login | Authenticate operator, secure session cookie |
| POST | /auth/logout | Revoke session |
| GET | /auth/me | Current operator |
| GET/POST | /servers | List/create server |
| GET/PATCH/DELETE | /servers/:id | Read/update/soft-delete |
| PUT/DELETE | /servers/:id/secrets/:name | Set/remove write-only credential |
| POST | /servers/:id/test | Bounded connection test |
| POST | /servers/:id/discover | Refresh registry |
| GET | /servers/:id/health | Current and recent checks |
| GET | /tools | Filter by server, enabled, text |
| GET/PATCH | /tools/:id | Inspect schema or toggle enabled |
| GET/POST | /client-keys | List/create; show plaintext once |
| DELETE | /client-keys/:id | Revoke and close affected sessions |
| GET/POST | /policies | List/create |
| PATCH/DELETE | /policies/:id | Edit/delete |
| GET | /traffic | Filtered cursor-paginated calls |
| GET | /traffic/:id | Call details and permitted captured payload |
| GET | /metrics/overview | Counts, outcomes, latency, health |
| GET | /metrics/timeseries | Bucketed traffic and latency |
| GET | /metrics/tools | Per-tool aggregate statistics |
| GET | /events | Authenticated SSE for dashboard updates |
| POST | /playground/call | Invoke through same policy/router path |
| GET/PATCH | /settings | Retention and capture configuration |
| GET | /audit | Paginated audit log |
| GET | /healthz | Process liveness, no sensitive details |
| GET | /readyz | DB and configuration readiness |

Server creation validates transport-specific fields. Example HTTP server: `{slug:"echo",displayName:"Echo",transport:"streamable-http",url:"http://fixtures:8090/mcp",enabled:true,timeoutMs:30000}`. Credentials supplied separately. Stdio registration restricted to approved local command templates, never arbitrary browser-submitted commands by default. Playground uses an explicit selected client-key policy identity or a dedicated scoped playground principal; no bypass. It must display confirmation before invoking tools not explicitly operator-classified as read-only.

## 8. Security and trust model

Harbor is a privileged intermediary, not a sandbox or prompt-injection defense. Treat tool descriptions and results as untrusted content. Escape all UI text, render JSON safely, do not execute HTML or scripts from tools. Tool annotations are advisory. No automatic tool execution from logs or descriptions.

- Bind published ports to 127.0.0.1 by default. For remote access require TLS reverse proxy, explicit allowed origins and trusted proxy configuration. Never use wildcard CORS with credentials. Validate Host/Origin and protect against DNS rebinding.
- Bootstrap operator using local CLI or one-time startup secret; no default password. Argon2id password hashing, random session tokens stored hashed, HttpOnly SameSite cookies, Secure in HTTPS mode, CSRF tokens, login throttling. No public signup.
- Client keys: cryptographically random 32-byte secret, display once, store hash and prefix, constant-time verification where applicable. Scope by policy, expiry and revocation. Default deny until operator grants access; demo bootstrap explicitly grants fixture tools. Re-evaluate policy on every call. Existing in-flight calls may finish after policy changes; document this boundary.
- Encrypt upstream secrets at rest with authenticated encryption (AES-256-GCM, unique random nonce, associated data binding server and secret name). Master key supplied locally via mounted secret file; never store beside ciphertext in DB. Document rotation and backup. Never log auth headers, environment values or session tokens.
- SSRF: HTTP targets are privileged configuration. Default deny arbitrary network destinations; require operator-approved exact origins/ports, including explicit local fixture allowlist. Resolve and validate addresses at connection time, pin validated destinations or use a controlled egress proxy, disable redirects by default, block cloud metadata/link-local destinations and unapproved private networks. Validate IPv4/IPv6 and DNS rebinding. Enforce egress at network layer for production. Do not rely on URL string checks alone.
- Stdio executes code with host/container privileges. Disabled by default except bundled fixtures; only trusted operator-managed templates with executable allowlist, no shell, minimal env, fixed working directory, resource/process limits. Never auto-install npm packages from dashboard input. Do not mount Docker socket. For arbitrary third-party code recommend separate isolated containers with restricted network/filesystem. Document that stdio is not a security boundary.
- Limit request body (default 1 MiB), response capture (32 KiB per field), upstream response (configurable 8 MiB where transport permits), concurrent calls (global 100, per server 10), sessions (100), discovery pages and schema sizes. Fail predictably under overload.
- Payload capture OFF by default. Before enabling, warn that arbitrary secrets may evade redaction. Redact configured JSON paths and common credential keys recursively before persistence, never capture headers; truncate safely, store only text/JSON, omit binary data. Provide deletion and retention controls. Redaction is best effort, not a guarantee.
- Separate operator access from MCP client access. Audit server changes, policy changes, key creation/revocation, capture settings and secret changes without secret values.

## 9. Observability

Capture one terminal event per accepted tool call, including denied/failed calls, plus separate protocol/health metrics as appropriate. Trace ID is generated by Harbor; optionally propagate standard trace context only to approved upstreams. Never conflate JSON-RPC request IDs with trace IDs. Record monotonic elapsed time; wall-clock UTC start for charts. Record gateway overhead separately from upstream latency where measurable.

Use bounded in-memory queue (default 10,000 events), batch inserts every second or 200 events. If DB is unavailable, bounded retries with backoff; drop telemetry on saturation and increment visible dropped-event counter. This is best-effort telemetry, not a durable compliance audit system. Configuration and security audit writes must be transactional and fail closed if persistence fails. On shutdown flush within deadline. UI exposes telemetry degradation and last successful write. Never block tool execution indefinitely for logging.

Metrics definitions: total calls = terminal tool-call records; success rate = success / all recorded calls (show denominator and denied separately); upstream error rate = upstream failures / forwarded calls; P50/P95/P99 = percentile_cont over relevant completed forwarded calls, label sample size; throughput = calls per time bucket; health = most recent check within freshness window. Missing values display em dash, not zero. Time ranges 15m, 1h, 24h, 7d; UTC storage, local display. Fill empty count buckets with zero, latency with null. Start with indexed SQL aggregation; add rollups only after profiling. SSE sends small invalidation/summary events, heartbeat and reconnect; UI refetches on reconnect, does not assume guaranteed delivery. Cap subscribers and clean up on disconnect.

## 10. Dashboard design

Design a polished developer tool, not a marketing template. Navy/teal Harbor identity, neutral surfaces, light/dark themes, accessible contrast, consistent typography and spacing. Use local/system fonts. Sidebar: Overview, Servers, Tools, Traffic, Policies, Playground, Settings. Header: environment label, connection status, time filter where relevant. Responsive down to mobile; prioritize desktop workflows. All screens need loading, empty, error, stale and permission states. No fake production metrics. Demo data clearly labeled and isolated.

### Overview

Cards: total calls, success rate, P95 latency, healthy servers. Time-series request volume and outcomes, latency chart, busiest tools, recent failures, server health. Click cards/rows to filtered Traffic or Server details. Show dropped telemetry warning and last update. Global time range applies consistently.

### Servers

Search/filter by transport and health. Table with name, transport, status, tool count, last discovery, latency, enabled state. Add wizard: transport, endpoint/template, credentials, test, discover, save. Server detail tabs: Overview, Tools, Traffic, Configuration. Test connection and refresh tools with explicit pending state. Secret inputs write-only. Disable/delete confirmation explains impact.

### Tools

Search aliases, original names, descriptions and server. Show schema viewer, annotations, operator read-only classification (later persist as explicit tool setting), enabled state and usage stats. Tool detail links to playground and filtered traffic. Show schema changes and stale discovery status. Never trust descriptions as HTML.

### Traffic

Live toggle, time range, filters by server/tool/client/outcome/source/trace ID. Table columns timestamp, alias, server, status, duration, client label. Click opens detail drawer: trace ID, timeline, request metadata, upstream duration, result/error, captured payload if enabled, truncation/redaction indicators. Copy sanitized JSON. No automatic replay. Pause live updates while inspecting; preserve filters in URL. Cursor pagination, no unbounded DOM.

### Policies and keys

Create scoped keys, copy once, revoke with confirmation. Rule editor with explicit allow/deny and target selectors. Show effective access preview for a selected principal. Deny precedence; default deny. Global disable always wins. Rate-limit controls appear only when implemented. Audit history visible to operator.

### Playground

Select server/tool, show schema-generated inputs for simple JSON schema plus raw JSON editor for complex schemas. Validate locally and on backend. Select policy identity. Confirm potentially side-effecting calls. Show result, duration, trace ID and link to traffic. No LLM required. Never execute on page load.

### Settings

Retention, payload capture, allowed origins/targets (privileged settings may require config restart), audit, connection instructions, version and health. Provide copyable generic MCP client config and documented examples tested against actual clients. Never expose key after creation. No external account signup.

## 11. Configuration and local deployment

Docker Compose services: `gateway`, `web`, `postgres`, optional `fixtures` profile. Internal network for DB; do not publish DB port. Publish gateway/UI to loopback. Persistent named DB volume, health checks, migration job or safe startup migration lock, non-root containers, read-only filesystem where feasible, pinned base images. UI calls same-origin management proxy or explicitly configured backend; no secrets in NEXT_PUBLIC variables. Use a local secret file generated by bootstrap script. Provide `make init`, `make up`, `make demo`, `make test`, `make down` or equivalent cross-platform documented commands. `make demo` provisions fixture servers and scoped key locally, prints key once, and can be rerun safely without duplicating servers. No external MCP integrations enabled by default.

Example config (environment references resolved server-side, never returned to UI):

```yaml
listen: 0.0.0.0 # inside container; host publication is loopback only
allowedOrigins: [http://localhost:3000]
allowedUpstreamOrigins: [http://fixtures:8090]
servers:
  - slug: echo
    transport: streamable-http
    url: http://fixtures:8090/mcp
    timeoutMs: 30000
telemetry:
  capturePayloads: false
  retentionDays: 7
  payloadRetentionHours: 24
```

Define config precedence: environment for deployment secrets and hard security limits; file for bootstrap defaults; DB for operator-managed configuration. Import file explicitly/idempotently; do not overwrite dashboard edits on restart. Validate startup config and report actionable errors without values. Document backup via pg_dump plus separate protected master-key backup; restore test, upgrades, rollback limitations and volume deletion warning.

Client configuration example (exact syntax varies by client; verify in docs):

```json
{"mcpServers":{"harbor":{"url":"http://localhost:8080/mcp","headers":{"Authorization":"Bearer YOUR_HARBOR_KEY"}}}}
```

Clients that cannot configure bearer headers are not supported until an appropriate secure authentication flow is implemented. Do not disable authentication to make them work.

## 12. Built-in fixtures and demo

Provide deterministic local MCP servers using official SDK. Echo: echo_text and get_fixture_info. Calculator: add/multiply with finite numeric validation. Slow: bounded delay with cancellation/progress where supported. Flaky: deterministic configurable failure sequence, protocol error and tool error variants. Add schema-change fixture, pagination fixture, and malformed transport fixture for tests. Include both HTTP and stdio variants. All demo calls operate on synthetic data; no external network. Demo UI includes a button to generate a small, explicitly labeled batch of fixture calls via real gateway routing. Do not prepopulate fake metrics in normal installations.

## 13. Later features (after MVP)

Rate limiting: token bucket or sliding window, atomic Redis Lua or equivalent for multi-replica use, per key/server/tool limits, explicit fail-closed behavior when configured limiter unavailable, Retry-After where protocol appropriate. Circuit breaker: closed/open/half-open, bounded probes, only transport failures count by default. Cache: disabled by default, explicit operator allowlist of deterministic read-only tools, canonical argument hash + server/tool schema version + credential/principal scope, TTL and invalidation; never cache errors or mutations. Replay: explicit manual action, current policy enforcement, confirmation and audit, no automatic retries of writes. OpenTelemetry: optional local collector/exporter, opt-in destinations. OAuth: implement negotiated MCP authorization requirements, per-user upstream credentials, token audience validation, no token passthrough. Horizontal scaling: sticky/session-aware routing, distributed registry invalidation, stdio worker ownership and durable telemetry queue. Semantic discovery is not a priority and must not require an LLM provider; consider local lexical search first.

## 14. Testing and performance

Unit tests: alias collision stability, schema validation, policy precedence/default deny, key verification/revocation, redaction/truncation, encryption roundtrip, config validation, percentile query boundaries, error mapping. Integration tests use real PostgreSQL and fixture servers; test initialize/list/call, pagination, disabled tools, malformed inputs, unknown sessions, concurrent IDs, cancellation, timeout, upstream disconnect, tool errors, discovery refresh, key revocation, restart persistence, retention and DB outage. Test both transports and at least one real external MCP client locally without external services. Protocol tests assert supported capability negotiation and unsupported feature rejection. Security tests: SSRF including redirects/DNS rebinding, CSRF, origin checks, session ownership, secret leakage, XSS, command injection, oversized payloads, key scope and unauthorized management requests. Playwright: bootstrap/login, add fixture, discover, create key, playground, traffic details, policy deny, delete server, empty/error states. CI runs lint, typecheck, unit/integration/E2E, build and dependency audit; no external API credentials. Pin CI actions and avoid privileged workflows on untrusted PRs.

Load test with local fast fixture: 50 concurrent clients, 100 calls/s for 60s on documented hardware; target gateway-added P95 overhead under 25ms excluding upstream execution and connection setup, zero unexpected errors, no unbounded memory growth. These are targets, not claims. Report measured throughput, overhead, hardware and dropped telemetry. Test slow upstream isolation and queue saturation. Do not optimize before measuring.

## 15. Implementation milestones

1. **Foundation:** monorepo, strict TS, lint/format, CI, Compose, migrations, health endpoints, fixture servers. Gate: clean checkout boots and tests pass offline after dependencies are installed.
2. **Protocol core:** HTTP/stdio upstream connections, downstream MCP endpoint, discovery, stable aliases, routing, lifecycle, errors. Gate: real MCP client invokes two fixtures through one endpoint.
3. **Control and security:** operator bootstrap/session, client keys, default-deny policies, server CRUD, secret storage, allowlists, audit, limits. Gate: denied calls never reach upstream; secret and session tests pass. Do not expose milestone 2 publicly.
4. **Telemetry:** terminal events, queue, retention, aggregate queries, SSE, health checks. Gate: real calls appear with correct outcomes, latency and failure degradation behavior.
5. **Dashboard:** all seven pages, responsive layouts, connection wizard, playground, filtered traffic, policy management. Gate: complete Playwright journey using only fixtures.
6. **Release:** documentation, screenshots from actual app, demo script, security review, backup/restore test, load report, Docker images, tagged release. Gate: independent developer follows README successfully; all launch acceptance criteria pass.
7. **Post-MVP:** rate limiting, circuit breakers, optional caching, replay, OTel and OAuth in separate reviewed increments.

## 16. Definition of done and README

README must include product explanation, architecture, real screenshots, quickstart, offline demo, tested client configurations, supported protocol versions/capabilities, security model, known limitations, troubleshooting, contributing and license. Include a threat model and a disclosure policy (`SECURITY.md`). Document that no commercial services are required, but users connecting external servers are responsible for their own access and terms. Include a comparison of Harbor's measured capabilities rather than unverified competitor claims. Before release check name, domain, package and trademark availability; MCP Harbor is a working name, not a cleared trademark. Apache-2.0 is a proposed license, confirm before publication.

Final acceptance checklist:
- [ ] Fresh install and local demo work without external credentials or runtime internet.
- [ ] Real client discovers and calls multiple fixture servers through one endpoint.
- [ ] Policy denial, key revocation and disabled tools enforced at execution time.
- [ ] Traffic, metrics, health and playground reflect actual calls.
- [ ] Payload capture disabled by default; secrets never returned or logged.
- [ ] Supported MCP capabilities documented and tested; unsupported features not advertised.
- [ ] Failure, cancellation, timeout and overload behavior tested.
- [ ] SSRF, stdio trust, session ownership and origin protections verified.
- [ ] Data persists across restart; retention and backup/restore verified.
- [ ] CI, README, security docs, actual screenshots and measured load report complete.

## 17. Explicit design decisions to revisit

Single replica and single trust domain reduce complexity; do not market as enterprise multi-tenant infrastructure. PostgreSQL-only MVP avoids extra dependencies. Static upstream credentials mean Harbor is not yet an identity-delegating OAuth gateway. Telemetry is best effort and payload redaction cannot guarantee secret removal. HTTP compatibility depends on negotiated MCP version and client support; verify against current official documentation at implementation time. The initial UI and stack are recommendations, not user-mandated choices. No competitor, package-name or trademark availability research has been performed for this specification.
