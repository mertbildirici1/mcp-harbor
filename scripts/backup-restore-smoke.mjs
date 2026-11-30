#!/usr/bin/env node
/**
 * Smoke-test Postgres dump/restore for a marker table (safe on shared harbor DB).
 * Prefers host psql/pg_dump; falls back to `docker compose exec postgres`.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const useDocker = process.env.HARBOR_BACKUP_DOCKER === '1' || !commandExists('psql');

function commandExists(command) {
  const result = spawnSync(command, ['--version'], { encoding: 'utf8' });
  return result.status === 0;
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    ...opts,
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} failed: ${result.stderr || result.stdout || result.status}`,
    );
  }
  return result.stdout ?? '';
}

function sql(commandSql) {
  if (useDocker) {
    return run('docker', [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'harbor',
      '-d',
      'harbor',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      commandSql,
    ]);
  }
  return run('psql', [
    process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    commandSql,
  ]);
}

function sqlTuple(commandSql) {
  if (useDocker) {
    return run('docker', [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'harbor',
      '-d',
      'harbor',
      '-tAc',
      commandSql,
    ]).trim();
  }
  return run('psql', [
    process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
    '-tAc',
    commandSql,
  ]).trim();
}

function dumpTable(table) {
  if (useDocker) {
    return run('docker', [
      'compose',
      'exec',
      '-T',
      'postgres',
      'pg_dump',
      '-U',
      'harbor',
      '--no-owner',
      '--no-acl',
      '-t',
      table,
      'harbor',
    ]);
  }
  return run('pg_dump', [
    process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
    '--no-owner',
    '--no-acl',
    '-t',
    table,
  ]);
}

function restoreSql(sqlText) {
  if (useDocker) {
    return run(
      'docker',
      [
        'compose',
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'harbor',
        '-d',
        'harbor',
        '-v',
        'ON_ERROR_STOP=1',
      ],
      { input: sqlText },
    );
  }
  return run(
    'psql',
    [
      process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: sqlText },
  );
}

const dir = mkdtempSync(join(tmpdir(), 'harbor-backup-'));
const dumpPath = join(dir, 'harbor-marker.sql');
const marker = `harbor_backup_smoke_${Date.now()}`;

try {
  sql(`CREATE TABLE ${marker} (id int PRIMARY KEY); INSERT INTO ${marker}(id) VALUES (1);`);
  writeFileSync(dumpPath, dumpTable(marker));
  sql(`DROP TABLE ${marker};`);
  const missing = sqlTuple(`SELECT to_regclass('public.${marker}');`);
  if (missing) {
    throw new Error(`expected marker table dropped before restore, got ${missing}`);
  }
  restoreSql(readFileSync(dumpPath, 'utf8'));
  const restored = sqlTuple(`SELECT id FROM ${marker};`);
  if (restored !== '1') {
    throw new Error(`marker row missing after restore: ${JSON.stringify(restored)}`);
  }
  sql(`DROP TABLE ${marker};`);
  console.log('backup-restore smoke OK', {
    mode: useDocker ? 'docker-compose-postgres' : 'host-psql',
    dumpBytes: readFileSync(dumpPath).length,
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
