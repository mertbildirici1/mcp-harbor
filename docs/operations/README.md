# Operations

## Backup

Harbor MVP state spans:

1. **PostgreSQL** — schema/migrations (`packages/db`). Configuration durability is still thin in-process for some security objects; prefer treating a fresh demo bootstrap as ephemeral unless you have confirmed DB sync for your deployment.
2. **Master key** — `secrets/master.key` (or `HARBOR_MASTER_KEY_PATH`). **Back this up separately** from the database. Losing it makes encrypted secrets unrecoverable.
3. **Compose volume** — `harbor_pg` named volume.

### Postgres dump (local compose)

```bash
docker compose exec -T postgres pg_dump -U harbor harbor > backup-$(date +%Y%m%d).sql
cp secrets/master.key secrets/master.key.backup
chmod 600 secrets/master.key.backup
```

### Restore

```bash
# WARNING: destroys current DB contents for database `harbor`
docker compose exec -T postgres psql -U harbor -d harbor -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
docker compose exec -T postgres psql -U harbor -c "CREATE DATABASE harbor;" 2>/dev/null || true
cat backup-YYYYMMDD.sql | docker compose exec -T postgres psql -U harbor harbor
# Restore master key file to the path the gateway uses, then restart gateway
```

Automated smoke: `pnpm exec node scripts/backup-restore-smoke.mjs` (requires local Postgres on `DATABASE_URL`).

## Upgrades

1. `git fetch && git checkout <tag>`
2. `pnpm install`
3. `make migrate` (or Compose `migrate` service)
4. Rebuild images / restart gateway and web
5. Run `pnpm test` and hit `/healthz` + `/readyz`

Rollback: redeploy previous image tag and restore the matching DB dump + master key. Schema migrations may not auto-downgrade — restore from backup taken before migrate.

## Retention

Configured via `telemetry.retentionDays` / `payloadRetentionHours`. In-process telemetry store sweeps on an interval; durable DB retention jobs follow migrations as persistence deepens.

## Volume deletion warning

`docker compose down -v` deletes the Postgres volume. That is irreversible without a dump.
