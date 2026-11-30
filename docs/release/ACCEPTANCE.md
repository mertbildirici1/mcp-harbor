# Launch acceptance checklist

Mapped from [`SPEC.md`](../../SPEC.md) §16.

| #   | Criterion                                                      | Evidence                                                              |
| --- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | Fresh install / local demo without external credentials        | `./scripts/demo.sh`, README quickstart                                |
| 2   | Real client discovers/calls multiple fixtures via one endpoint | `tests/integration/protocol-routing.test.ts`                          |
| 3   | Policy denial, key revocation, disabled tools                  | `tests/integration/policy-deny.test.ts`, Policies UI                  |
| 4   | Traffic, metrics, health, playground reflect actual calls      | M4/M5 APIs + dashboard; telemetry integration test                    |
| 5   | Payload capture off by default; secrets not returned           | config defaults; secret store tests                                   |
| 6   | Supported MCP capabilities documented                          | README table                                                          |
| 7   | Failure / cancel / timeout / overload behavior tested          | cancellation + timeout integration tests; concurrency limits          |
| 8   | SSRF, stdio trust, session ownership, origin protections       | gateway auth modules + tests                                          |
| 9   | Backup/restore verified                                        | `scripts/backup-restore-smoke.mjs` + ops docs                         |
| 10  | CI, README, security docs, screenshots, load report            | GitHub Actions; `SECURITY.md`; `docs/screenshots`; `docs/performance` |

Persistence caveat: MVP keeps some security/telemetry state in-process; Postgres migrations and dump/restore cover the DB volume. Documented in ops notes.
