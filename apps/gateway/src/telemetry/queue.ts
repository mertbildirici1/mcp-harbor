import { EventEmitter } from 'node:events';
import type { TelemetryStore } from './store.js';
import type { ToolCallEvent } from './types.js';

/**
 * Best-effort telemetry queue. Never blocks tool execution for persistence.
 */
export class TelemetryQueue extends EventEmitter {
  private readonly buffer: ToolCallEvent[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private flushing = false;
  private closed = false;

  constructor(
    private readonly store: TelemetryStore,
    private readonly options: {
      maxQueue?: number;
      flushIntervalMs?: number;
      flushBatchSize?: number;
      /** Simulate DB outage for tests */
      persist?: (events: ToolCallEvent[]) => Promise<void>;
    } = {},
  ) {
    super();
    this.setMaxListeners(50);
  }

  get depth(): number {
    return this.buffer.length;
  }

  enqueue(event: ToolCallEvent): void {
    if (this.closed) {
      this.store.droppedEvents += 1;
      return;
    }
    const maxQueue = this.options.maxQueue ?? 10_000;
    if (this.buffer.length >= maxQueue) {
      this.store.droppedEvents += 1;
      this.emit('dropped', event);
      return;
    }
    this.buffer.push(event);
    this.emit('event', event);

    const batchSize = this.options.flushBatchSize ?? 200;
    if (this.buffer.length >= batchSize) {
      void this.flush();
    } else {
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.flushTimer) return;
    const interval = this.options.flushIntervalMs ?? 1_000;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, interval);
    this.flushTimer.unref?.();
  }

  async flush(): Promise<void> {
    if (this.flushing || this.buffer.length === 0) return;
    this.flushing = true;
    const batch = this.buffer.splice(0, this.buffer.length);
    try {
      if (this.options.persist) {
        await this.options.persist(batch);
      }
      this.store.ingest(batch);
      this.emit('flush', batch.length);
    } catch {
      // Bounded retry: put back up to capacity, drop the rest.
      const maxQueue = this.options.maxQueue ?? 10_000;
      const space = Math.max(0, maxQueue - this.buffer.length);
      const keep = batch.slice(0, space);
      const dropped = batch.length - keep.length;
      this.buffer.unshift(...keep);
      this.store.droppedEvents += dropped;
      this.store.markFlushFailure();
      this.emit('flush_error', dropped);
    } finally {
      this.flushing = false;
      if (this.buffer.length > 0 && !this.closed) {
        this.schedule();
      }
    }
  }

  async shutdown(timeoutMs = 2_000): Promise<void> {
    this.closed = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const flushPromise = this.flush();
    await Promise.race([
      flushPromise,
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }
}
