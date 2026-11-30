# Implementation

Source of truth: `SPEC.md`.

| Milestone | Status |
|---|---|
| 1 Foundation | Done |
| 2 Protocol core | Done |
| 3 Control / security | Done |
| 4 Telemetry | Not started |
| 5 Dashboard | Not started |
| 6 Release | Not started |

## Milestone 3

- Operator login/logout/me (Argon2id, HttpOnly session cookie, CSRF on mutations, login throttle)
- Client keys (create once, hashed at rest, Bearer on `/mcp`)
- Default-deny policies; deny overrides allow; enforced on list + call
- Denied calls do **not** acquire upstream connections
- Server create + discover; stdio command allowlist; upstream URL allowlist/SSRF checks
- AES-256-GCM secret storage (master key file)
- Audit log (safe metadata only)
- Session ownership bound to client key; revoke key closes sessions

### Tests

`pnpm test` — policy/unit/crypto/session tests + fixture integrations with Bearer keys.

Gate: denied tool never increments upstream acquisition counter; secret round-trip + AAD; operator session revoke works.

### Manual

```bash
make demo && make gateway
# copy printed client key
# MCP client → http://127.0.0.1:8080/mcp with Authorization: Bearer …
```

### Notes / limits

- Security state is in-process memory (DB schema exists; durable sync still thin)
- Traffic/metrics UI is Milestone 4–5
- Change demo operator password; don’t expose beyond loopback without TLS + hardening
