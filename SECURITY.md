# Security Policy

## Disclosure

Report vulnerabilities privately to the repository owner via GitHub Security Advisories
(preferred) or a private email contact listed on the GitHub profile. Do not open public
issues for exploitable flaws.

Please include:

- Affected version / commit
- Reproduction steps on a local Harbor install
- Impact (auth bypass, secret exposure, SSRF, etc.)

We aim to acknowledge reports within 7 days.

## Trust model (summary)

Harbor is a **privileged intermediary**, not a sandbox or prompt-injection defense.

- Tool descriptions and results are **untrusted content**. Escape UI text; never execute HTML/scripts from tools.
- Default bind is **loopback**. Remote exposure requires TLS reverse proxy, explicit origins, and operator hardening.
- **Local open UI** (default on loopback): the dashboard can open without a password for loopback browsers. MCP still requires Bearer keys. Set `HARBOR_LOCAL_OPEN_UI=false` when the UI may be reachable more broadly.
- **Default-deny** policies for MCP client keys. Deny overrides allow.
- Upstream HTTP targets are allowlisted (SSRF controls). Stdio is allowlisted templates only — not a security boundary.
- Secrets use AES-256-GCM at rest with a local master key file. Payload capture is **off** by default.
- Telemetry is best-effort; redaction cannot guarantee secret removal if capture is enabled.

Full design: [`SPEC.md`](./SPEC.md) §8 and [`docs/security/`](./docs/security/).

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Out of scope for MVP

Multi-tenant isolation, OAuth token passthrough, automatic secret redaction guarantees,
and defending against malicious tool _behavior_ inside trusted stdio processes.
