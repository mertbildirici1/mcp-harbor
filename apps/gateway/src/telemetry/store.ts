import { randomUUID } from 'node:crypto';
import type { HealthCheckEvent, TelemetryStatus, ToolCallEvent } from './types.js';

export class TelemetryStore {
  private calls: ToolCallEvent[] = [];
  private health: HealthCheckEvent[] = [];
  droppedEvents = 0;
  lastFlushAt: Date | null = null;
  lastFlushOk = true;
  private readonly maxRecords: number;

  constructor(maxRecords = 50_000) {
    this.maxRecords = maxRecords;
  }

  ingest(events: ToolCallEvent[]): void {
    if (events.length === 0) return;
    this.calls.push(...events);
    if (this.calls.length > this.maxRecords) {
      const overflow = this.calls.length - this.maxRecords;
      this.calls.splice(0, overflow);
      this.droppedEvents += overflow;
    }
    this.lastFlushAt = new Date();
    this.lastFlushOk = true;
  }

  markFlushFailure(): void {
    this.lastFlushOk = false;
  }

  recordHealth(event: Omit<HealthCheckEvent, 'id'>): HealthCheckEvent {
    const full: HealthCheckEvent = { ...event, id: randomUUID() };
    this.health.push(full);
    if (this.health.length > this.maxRecords) {
      this.health.splice(0, this.health.length - this.maxRecords);
    }
    return full;
  }

  status(queueDepth: number): TelemetryStatus {
    return {
      droppedEvents: this.droppedEvents,
      queueDepth,
      lastFlushAt: this.lastFlushAt?.toISOString() ?? null,
      lastFlushOk: this.lastFlushOk,
      degraded: this.droppedEvents > 0 || !this.lastFlushOk,
    };
  }

  listTraffic(input: {
    limit?: number;
    cursor?: string;
    outcome?: string;
    alias?: string;
    serverId?: string;
    toolId?: string;
    clientKeyId?: string;
    traceId?: string;
    since?: Date;
  }): { items: ToolCallEvent[]; nextCursor: string | null } {
    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    let rows = [...this.calls].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

    if (input.since) {
      rows = rows.filter((row) => row.startedAt >= input.since!);
    }
    if (input.outcome) rows = rows.filter((row) => row.outcome === input.outcome);
    if (input.alias) rows = rows.filter((row) => row.aliasSnapshot === input.alias);
    if (input.serverId) rows = rows.filter((row) => row.serverId === input.serverId);
    if (input.toolId) rows = rows.filter((row) => row.toolId === input.toolId);
    if (input.clientKeyId) rows = rows.filter((row) => row.clientKeyId === input.clientKeyId);
    if (input.traceId) rows = rows.filter((row) => row.traceId === input.traceId);

    let start = 0;
    if (input.cursor) {
      const idx = rows.findIndex((row) => row.id === input.cursor);
      start = idx >= 0 ? idx + 1 : 0;
    }

    const items = rows.slice(start, start + limit);
    const next = start + limit < rows.length ? (items[items.length - 1]?.id ?? null) : null;
    return { items, nextCursor: next };
  }

  getCall(id: string): ToolCallEvent | undefined {
    return this.calls.find((row) => row.id === id);
  }

  overview(since: Date): {
    totalCalls: number;
    success: number;
    denied: number;
    forwarded: number;
    upstreamErrors: number;
    successRate: number | null;
    upstreamErrorRate: number | null;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    latencySampleSize: number;
  } {
    const rows = this.calls.filter((row) => row.startedAt >= since);
    const totalCalls = rows.length;
    const success = rows.filter((row) => row.outcome === 'success').length;
    const denied = rows.filter((row) => row.outcome === 'denied').length;
    const forwarded = rows.filter((row) => row.outcome !== 'denied' && row.outcome !== 'invalid');
    const upstreamErrors = forwarded.filter(
      (row) =>
        row.outcome === 'upstream_unavailable' ||
        row.outcome === 'tool_error' ||
        row.outcome === 'timeout',
    ).length;
    const latencies = forwarded
      .map((row) => row.durationMs)
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => a - b);

    return {
      totalCalls,
      success,
      denied,
      forwarded: forwarded.length,
      upstreamErrors,
      successRate: totalCalls === 0 ? null : success / totalCalls,
      upstreamErrorRate: forwarded.length === 0 ? null : upstreamErrors / forwarded.length,
      p50: percentile(latencies, 0.5),
      p95: percentile(latencies, 0.95),
      p99: percentile(latencies, 0.99),
      latencySampleSize: latencies.length,
    };
  }

  timeseries(
    since: Date,
    bucketMs: number,
  ): Array<{
    bucketStart: string;
    calls: number;
    success: number;
    denied: number;
    errors: number;
    p95: number | null;
  }> {
    const now = Date.now();
    const start = since.getTime();
    const buckets: Array<{
      bucketStart: string;
      calls: number;
      success: number;
      denied: number;
      errors: number;
      durations: number[];
    }> = [];

    for (let t = start; t <= now; t += bucketMs) {
      buckets.push({
        bucketStart: new Date(t).toISOString(),
        calls: 0,
        success: 0,
        denied: 0,
        errors: 0,
        durations: [],
      });
    }

    for (const row of this.calls) {
      if (row.startedAt < since) continue;
      const idx = Math.floor((row.startedAt.getTime() - start) / bucketMs);
      const bucket = buckets[idx];
      if (!bucket) continue;
      bucket.calls += 1;
      if (row.outcome === 'success') bucket.success += 1;
      if (row.outcome === 'denied') bucket.denied += 1;
      if (
        row.outcome === 'upstream_unavailable' ||
        row.outcome === 'tool_error' ||
        row.outcome === 'timeout'
      ) {
        bucket.errors += 1;
      }
      if (row.outcome !== 'denied' && row.outcome !== 'invalid') {
        bucket.durations.push(row.durationMs);
      }
    }

    return buckets.map((bucket) => ({
      bucketStart: bucket.bucketStart,
      calls: bucket.calls,
      success: bucket.success,
      denied: bucket.denied,
      errors: bucket.errors,
      p95: percentile(
        [...bucket.durations].sort((a, b) => a - b),
        0.95,
      ),
    }));
  }

  toolsAggregate(since: Date): Array<{
    alias: string;
    calls: number;
    success: number;
    errors: number;
    p95: number | null;
  }> {
    const map = new Map<
      string,
      { alias: string; calls: number; success: number; errors: number; durations: number[] }
    >();
    for (const row of this.calls) {
      if (row.startedAt < since) continue;
      const entry = map.get(row.aliasSnapshot) ?? {
        alias: row.aliasSnapshot,
        calls: 0,
        success: 0,
        errors: 0,
        durations: [],
      };
      entry.calls += 1;
      if (row.outcome === 'success') entry.success += 1;
      if (
        row.outcome === 'upstream_unavailable' ||
        row.outcome === 'tool_error' ||
        row.outcome === 'timeout'
      ) {
        entry.errors += 1;
      }
      if (row.outcome !== 'denied' && row.outcome !== 'invalid') {
        entry.durations.push(row.durationMs);
      }
      map.set(row.aliasSnapshot, entry);
    }

    return [...map.values()]
      .map((entry) => ({
        alias: entry.alias,
        calls: entry.calls,
        success: entry.success,
        errors: entry.errors,
        p95: percentile(
          [...entry.durations].sort((a, b) => a - b),
          0.95,
        ),
      }))
      .sort((a, b) => b.calls - a.calls);
  }

  latestHealthByServer(): Map<string, HealthCheckEvent> {
    const map = new Map<string, HealthCheckEvent>();
    for (const row of this.health) {
      const existing = map.get(row.serverId);
      if (!existing || existing.checkedAt < row.checkedAt) {
        map.set(row.serverId, row);
      }
    }
    return map;
  }

  retain(retentionMs: number): number {
    const cutoff = Date.now() - retentionMs;
    const before = this.calls.length;
    this.calls = this.calls.filter((row) => row.startedAt.getTime() >= cutoff);
    this.health = this.health.filter((row) => row.checkedAt.getTime() >= cutoff);
    return before - this.calls.length;
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx] ?? null;
}
