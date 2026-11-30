import type { HarborOutcome } from '../mcp/errors.js';

export interface ToolCallEvent {
  id: string;
  traceId: string;
  clientKeyId: string | null;
  serverId: string | null;
  toolId: string | null;
  aliasSnapshot: string;
  source: 'mcp' | 'playground';
  outcome: HarborOutcome;
  startedAt: Date;
  durationMs: number;
  upstreamMs: number | null;
  requestBytes: number;
  responseBytes: number;
  errorCode: string | null;
  sanitizedError: string | null;
  payloadCaptured: boolean;
  configVersion: number;
}

export interface HealthCheckEvent {
  id: string;
  serverId: string;
  checkedAt: Date;
  status: 'healthy' | 'unhealthy' | 'unknown';
  latencyMs: number | null;
  sanitizedError: string | null;
}

export interface TelemetryStatus {
  droppedEvents: number;
  queueDepth: number;
  lastFlushAt: string | null;
  lastFlushOk: boolean;
  degraded: boolean;
}
