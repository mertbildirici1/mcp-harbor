import { connectUpstream } from '../mcp/upstream.js';
import type { ToolRegistry } from '../registry/registry.js';
import type { TelemetryStore } from './store.js';

export class ServerHealthMonitor {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly registry: ToolRegistry,
    private readonly store: TelemetryStore,
    private readonly allowedUpstreamOrigins: string[],
    private readonly intervalMs = 30_000,
  ) {}

  start(): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<void> {
    for (const server of this.registry.listServers()) {
      if (!server.enabled) {
        this.store.recordHealth({
          serverId: server.id,
          checkedAt: new Date(),
          status: 'unknown',
          latencyMs: null,
          sanitizedError: 'disabled',
        });
        continue;
      }

      const started = performance.now();
      try {
        const connection = await connectUpstream(server, {
          allowedUpstreamOrigins: this.allowedUpstreamOrigins,
          label: `health-${server.slug}`,
        });
        try {
          await connection.client.listTools({}, { timeout: Math.min(server.timeoutMs, 5_000) });
          this.store.recordHealth({
            serverId: server.id,
            checkedAt: new Date(),
            status: 'healthy',
            latencyMs: Math.round(performance.now() - started),
            sanitizedError: null,
          });
        } finally {
          await connection.close();
        }
      } catch (error) {
        this.store.recordHealth({
          serverId: server.id,
          checkedAt: new Date(),
          status: 'unhealthy',
          latencyMs: Math.round(performance.now() - started),
          sanitizedError:
            error instanceof Error ? error.message.slice(0, 240) : 'health check failed',
        });
      }
    }
  }
}
