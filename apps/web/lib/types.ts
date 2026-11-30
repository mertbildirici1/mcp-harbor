import type { TimeRange } from './api';

export type { TimeRange };

export interface Operator {
  id: string;
  username: string;
}

export interface TelemetryStatus {
  droppedEvents: number;
  queueDepth: number;
  lastFlushAt: string | null;
  lastFlushOk: boolean;
  degraded: boolean;
}

export interface MetricsOverview {
  range: TimeRange;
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
  healthyServers: number;
  serversChecked: number;
  telemetry: TelemetryStatus;
}

export interface TimeseriesBucket {
  bucketStart: string;
  calls: number;
  success: number;
  denied: number;
  errors: number;
  p95: number | null;
}

export interface ToolAggregate {
  alias: string;
  calls: number;
  success: number;
  errors: number;
  p95: number | null;
}

export interface TrafficItem {
  id: string;
  traceId: string;
  clientKeyId: string | null;
  serverId: string | null;
  toolId: string | null;
  alias: string;
  source: 'mcp' | 'playground';
  outcome: string;
  startedAt: string;
  durationMs: number;
  upstreamMs: number | null;
  requestBytes: number;
  responseBytes: number;
  errorCode: string | null;
  sanitizedError: string | null;
  payloadCaptured: boolean;
  configVersion: number;
}

export interface ServerRow {
  id: string;
  slug: string;
  displayName: string;
  transport: 'streamable-http' | 'stdio';
  url: string | null;
  enabled: boolean;
  timeoutMs: number;
}

export interface ToolRow {
  id: string;
  serverId: string;
  serverSlug: string;
  originalName: string;
  alias: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  enabled: boolean;
}

export interface ClientKeyRow {
  id: string;
  label: string;
  keyPrefix: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface PolicyRow {
  id: string;
  name: string;
  clientKeyId: string | null;
  serverId: string | null;
  toolId: string | null;
  effect: 'allow' | 'deny';
  enabled: boolean;
}
