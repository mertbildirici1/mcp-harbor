# Implementation

Source of truth: `SPEC.md`.

| Milestone            | Status |
| -------------------- | ------ |
| 1 Foundation         | Done   |
| 2 Protocol core      | Done   |
| 3 Control / security | Done   |
| 4 Telemetry          | Done   |
| 5 Dashboard          | Done   |
| 6 Release            | Done   |

## Milestone 6

- Full README (quickstart, architecture, capabilities, security, limits, troubleshooting)
- `SECURITY.md` + security docs; `CONTRIBUTING.md`
- Ops: backup/restore notes + `scripts/backup-restore-smoke.mjs`
- Demo script `scripts/demo.sh`; screenshot capture `scripts/capture-screenshots.mjs`
- Load report script + `docs/performance/`
- Acceptance checklist + `docs/release/v0.1.0.md`
- GitHub release tag **v0.1.0** (source packaging — **not** a public hosted deploy)

### Gate

Independent developer can follow README on loopback; CI green; docs + tag published.

### Explicit non-goal

Release does **not** make Harbor reachable on the public internet.
