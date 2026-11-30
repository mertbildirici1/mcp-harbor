#!/usr/bin/env node
/**
 * Lightweight local load probe against Harbor.
 * Set HARBOR_LOAD_KEY to measure tools/call latency through /mcp.
 */
import { writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const base = process.env.HARBOR_URL ?? 'http://127.0.0.1:8080';
const key = process.env.HARBOR_LOAD_KEY;
const iterations = Number(process.env.HARBOR_LOAD_ITERS ?? 50);

const hardware = {
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  cpus: cpus().length,
  totalMemGb: Math.round(totalmem() / 1024 ** 3),
};

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx] ?? null;
}

const report = {
  title: 'MCP Harbor load report',
  generatedAt: new Date().toISOString(),
  hardware,
  methodology: {
    note: 'SPEC §14 targets are aspirational. When a key is set, samples are end-to-end call latency including upstream fixture time — not isolated gateway overhead.',
    target: '50 concurrent / 100 rps / P95 gateway overhead <25ms (not claimed)',
    iterations,
    endpoint: `${base}/mcp`,
  },
  healthz: null,
  toolCalls: null,
};

const healthStarted = performance.now();
const health = await fetch(`${base}/healthz`);
report.healthz = {
  ok: health.ok,
  status: health.status,
  latencyMs: Math.round(performance.now() - healthStarted),
  body: health.ok ? await health.json() : await health.text(),
};

if (!key) {
  report.toolCalls = {
    skipped: true,
    reason: 'Set HARBOR_LOAD_KEY to a valid Harbor client key to measure tools/call latency.',
  };
} else {
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${key}` },
    },
  });
  const client = new Client({ name: 'harbor-load', version: '0.1.0' });
  await client.connect(transport);
  const samples = [];
  let errors = 0;
  for (let i = 0; i < iterations; i += 1) {
    const started = performance.now();
    try {
      await client.callTool({
        name: 'echo_echo_text',
        arguments: { text: `load-${i}` },
      });
      samples.push(performance.now() - started);
    } catch {
      errors += 1;
    }
  }
  samples.sort((a, b) => a - b);
  report.toolCalls = {
    iterations,
    errors,
    p50Ms: percentile(samples, 0.5),
    p95Ms: percentile(samples, 0.95),
    p99Ms: percentile(samples, 0.99),
    meanMs: samples.length
      ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
      : null,
  };
  await client.close().catch(() => undefined);
}

const out = join(dirname(fileURLToPath(import.meta.url)), '../docs/performance/load-report.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
