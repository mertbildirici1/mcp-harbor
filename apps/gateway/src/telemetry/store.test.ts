import { describe, expect, it } from 'vitest';
import { TelemetryStore } from './store.js';
import type { ToolCallEvent } from './types.js';

function event(
  partial: Partial<ToolCallEvent> & Pick<ToolCallEvent, 'id' | 'outcome'>,
): ToolCallEvent {
  return {
    traceId: partial.traceId ?? '00000000-0000-4000-8000-000000000001',
    clientKeyId: partial.clientKeyId ?? null,
    serverId: partial.serverId ?? null,
    toolId: partial.toolId ?? null,
    aliasSnapshot: partial.aliasSnapshot ?? 'echo_echo_text',
    source: partial.source ?? 'mcp',
    startedAt: partial.startedAt ?? new Date(),
    durationMs: partial.durationMs ?? 12,
    upstreamMs: partial.upstreamMs ?? 10,
    requestBytes: partial.requestBytes ?? 8,
    responseBytes: partial.responseBytes ?? 16,
    errorCode: partial.errorCode ?? null,
    sanitizedError: partial.sanitizedError ?? null,
    payloadCaptured: false,
    configVersion: 1,
    ...partial,
  };
}

describe('TelemetryStore', () => {
  it('aggregates outcomes and latency percentiles', () => {
    const store = new TelemetryStore();
    const now = new Date();
    store.ingest([
      event({ id: 'a', outcome: 'success', durationMs: 10, startedAt: now }),
      event({ id: 'b', outcome: 'success', durationMs: 20, startedAt: now }),
      event({ id: 'c', outcome: 'denied', durationMs: 1, startedAt: now, upstreamMs: null }),
      event({ id: 'd', outcome: 'tool_error', durationMs: 30, startedAt: now }),
      event({ id: 'e', outcome: 'timeout', durationMs: 40, startedAt: now }),
    ]);

    const overview = store.overview(new Date(Date.now() - 60_000));
    expect(overview.totalCalls).toBe(5);
    expect(overview.success).toBe(2);
    expect(overview.denied).toBe(1);
    expect(overview.forwarded).toBe(4);
    expect(overview.upstreamErrors).toBe(2);
    expect(overview.successRate).toBeCloseTo(0.4);
    expect(overview.p50).toBe(20);
    expect(overview.p95).toBe(40);
    expect(overview.latencySampleSize).toBe(4);
  });

  it('drops oldest records when max capacity exceeded', () => {
    const store = new TelemetryStore(2);
    store.ingest([
      event({ id: '1', outcome: 'success' }),
      event({ id: '2', outcome: 'success' }),
      event({ id: '3', outcome: 'success' }),
    ]);
    expect(store.getCall('1')).toBeUndefined();
    expect(store.getCall('3')).toBeTruthy();
    expect(store.droppedEvents).toBe(1);
    expect(store.status(0).degraded).toBe(true);
  });

  it('retains only events within window', () => {
    const store = new TelemetryStore();
    store.ingest([
      event({ id: 'old', outcome: 'success', startedAt: new Date(Date.now() - 10_000) }),
      event({ id: 'new', outcome: 'success', startedAt: new Date() }),
    ]);
    const removed = store.retain(5_000);
    expect(removed).toBe(1);
    expect(store.getCall('old')).toBeUndefined();
    expect(store.getCall('new')).toBeTruthy();
  });
});
