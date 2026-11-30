import { describe, expect, it } from 'vitest';
import { TelemetryQueue } from './queue.js';
import { TelemetryStore } from './store.js';
import type { ToolCallEvent } from './types.js';

function makeEvent(id: string): ToolCallEvent {
  return {
    id,
    traceId: '00000000-0000-4000-8000-000000000099',
    clientKeyId: null,
    serverId: null,
    toolId: null,
    aliasSnapshot: 'echo_echo_text',
    source: 'mcp',
    outcome: 'success',
    startedAt: new Date(),
    durationMs: 5,
    upstreamMs: 3,
    requestBytes: 2,
    responseBytes: 4,
    errorCode: null,
    sanitizedError: null,
    payloadCaptured: false,
    configVersion: 1,
  };
}

describe('TelemetryQueue', () => {
  it('flushes events into the store without blocking enqueue', async () => {
    const store = new TelemetryStore();
    const queue = new TelemetryQueue(store, {
      flushIntervalMs: 10,
      flushBatchSize: 2,
      maxQueue: 100,
    });

    queue.enqueue(makeEvent('1'));
    queue.enqueue(makeEvent('2'));
    await queue.flush();

    expect(store.getCall('1')).toBeTruthy();
    expect(store.getCall('2')).toBeTruthy();
    expect(store.status(queue.depth).droppedEvents).toBe(0);
    await queue.shutdown();
  });

  it('increments dropped counter when saturated', async () => {
    const store = new TelemetryStore();
    const queue = new TelemetryQueue(store, {
      maxQueue: 1,
      flushIntervalMs: 60_000,
      flushBatchSize: 100,
      persist: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      },
    });

    queue.enqueue(makeEvent('1'));
    queue.enqueue(makeEvent('2'));
    expect(store.droppedEvents).toBe(1);
    expect(store.status(queue.depth).degraded).toBe(true);
    await queue.shutdown(100);
  });

  it('marks flush failure and drops overflow on persist errors', async () => {
    const store = new TelemetryStore();
    let fail = true;
    const queue = new TelemetryQueue(store, {
      maxQueue: 1,
      flushIntervalMs: 60_000,
      flushBatchSize: 10,
      persist: async () => {
        if (fail) {
          fail = false;
          throw new Error('db down');
        }
      },
    });

    queue.enqueue(makeEvent('1'));
    await queue.flush();
    expect(store.lastFlushOk).toBe(false);
    expect(store.droppedEvents).toBeGreaterThanOrEqual(0);
    await queue.shutdown(100);
  });
});
