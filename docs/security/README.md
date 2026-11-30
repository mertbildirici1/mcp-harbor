# Security notes

See also root [`SECURITY.md`](../../SECURITY.md) and [`SPEC.md`](../../SPEC.md) §8.

## Threat model (MVP)

| Asset               | Threat                 | Mitigation                                                  |
| ------------------- | ---------------------- | ----------------------------------------------------------- |
| Operator session    | CSRF / session theft   | HttpOnly cookie, CSRF on mutations, login throttle          |
| Client keys         | Leak / reuse           | Shown once, hashed at rest, revocable, default-deny policy  |
| Upstream secrets    | Disclosure             | AES-256-GCM + AAD; never returned by management APIs        |
| SSRF via server URL | Reach metadata / LAN   | Origin allowlist + connection-time checks                   |
| Stdio command       | Arbitrary exec         | Disabled except allowlisted templates                       |
| Telemetry payloads  | Secret capture         | Capture off by default; best-effort retention only          |
| Public exposure     | Unauthenticated access | Loopback bind by default; no wildcard CORS with credentials |

## Hardening checklist (before non-loopback use)

1. Terminate TLS at a reverse proxy; set Secure cookies.
2. Set strong operator password (never leave demo bootstrap enabled).
3. Restrict `HARBOR_ALLOWED_ORIGINS` and `HARBOR_ALLOWED_UPSTREAM_ORIGINS`.
4. Keep Postgres and master key off published networks; back up key separately.
5. Prefer isolated containers for untrusted stdio MCP servers.

## Explicit non-goals

Harbor does not sandbox tool execution, prevent prompt injection into clients, or provide
multi-tenant blast-radius isolation.
