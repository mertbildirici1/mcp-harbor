import { randomUUID } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import type { HarborConfig } from '@mcp-harbor/config';
import type { SecurityStore } from '../auth/store.js';
import { evaluatePolicy } from '../policy/engine.js';
import type { ToolRegistry } from '../registry/registry.js';
import type { TelemetryQueue } from '../telemetry/queue.js';
import type { ToolCallEvent } from '../telemetry/types.js';
import { Semaphore } from './concurrency.js';
import { invalidParams, mapUpstreamError, type HarborOutcome } from './errors.js';
import type { UpstreamConnectionManager } from './upstream.js';

const MAX_ARGUMENT_BYTES = 256_000;

export class ToolRouter {
  private readonly globalSemaphore: Semaphore;
  private readonly perServer = new Map<string, Semaphore>();
  /** Test hook: increments only when an upstream client is obtained. */
  upstreamAcquisitions = 0;

  constructor(
    private readonly registry: ToolRegistry,
    private readonly upstreams: UpstreamConnectionManager,
    private readonly config: HarborConfig,
    private readonly store: SecurityStore,
    private readonly telemetry?: TelemetryQueue,
  ) {
    this.globalSemaphore = new Semaphore(config.limits.maxConcurrentCalls);
  }

  private serverSemaphore(serverId: string): Semaphore {
    let semaphore = this.perServer.get(serverId);
    if (!semaphore) {
      semaphore = new Semaphore(this.config.limits.maxConcurrentCallsPerServer);
      this.perServer.set(serverId, semaphore);
    }
    return semaphore;
  }

  private emit(event: Omit<ToolCallEvent, 'id'> & { id?: string }): void {
    if (!this.telemetry) return;
    this.telemetry.enqueue({
      id: event.id ?? randomUUID(),
      traceId: event.traceId,
      clientKeyId: event.clientKeyId,
      serverId: event.serverId,
      toolId: event.toolId,
      aliasSnapshot: event.aliasSnapshot,
      source: event.source,
      outcome: event.outcome,
      startedAt: event.startedAt,
      durationMs: event.durationMs,
      upstreamMs: event.upstreamMs,
      requestBytes: event.requestBytes,
      responseBytes: event.responseBytes,
      errorCode: event.errorCode,
      sanitizedError: event.sanitizedError,
      payloadCaptured: event.payloadCaptured,
      configVersion: event.configVersion,
    });
  }

  async callTool(input: {
    alias: string;
    args?: Record<string, unknown>;
    sessionId: string;
    clientKeyId: string;
    signal: AbortSignal;
    source?: 'mcp' | 'playground';
  }): Promise<CallToolResult> {
    const traceId = randomUUID();
    const startedAt = new Date();
    const wallStart = performance.now();
    const source = input.source ?? 'mcp';
    const snapshot = this.registry.getSnapshot();
    const args = input.args ?? {};
    const requestBytes = Buffer.byteLength(JSON.stringify(args), 'utf8');

    let outcome: HarborOutcome = 'invalid';
    let serverId: string | null = null;
    let toolId: string | null = null;
    let upstreamMs: number | null = null;
    let responseBytes = 0;
    let errorCode: string | null = null;
    let sanitizedError: string | null = null;
    let releaseGlobal: (() => void) | null = null;
    let releaseServer: (() => void) | null = null;

    try {
      const tool = this.registry.getToolByAlias(input.alias);
      if (!tool || !tool.enabled) {
        outcome = 'invalid';
        errorCode = 'invalid_params';
        sanitizedError = `Unknown or disabled tool: ${input.alias}`;
        throw invalidParams(`Unknown or disabled tool: ${input.alias}`, traceId);
      }

      toolId = tool.id;
      serverId = tool.serverId;

      const decision = evaluatePolicy(this.store.listPolicies(), {
        clientKeyId: input.clientKeyId,
        serverId: tool.serverId,
        toolId: tool.id,
      });
      if (!decision.allowed) {
        outcome = 'denied';
        errorCode = 'denied';
        sanitizedError = decision.reason;
        throw new McpError(
          ErrorCode.InvalidRequest,
          `Tool call denied: ${decision.reason} (trace ${traceId})`,
        );
      }

      const server = this.registry.listServers().find((entry) => entry.id === tool.serverId);
      if (!server || !server.enabled) {
        outcome = 'upstream_unavailable';
        errorCode = 'upstream_unavailable';
        sanitizedError = `Upstream server unavailable for ${input.alias}`;
        throw new McpError(
          ErrorCode.InvalidRequest,
          `Upstream server unavailable for ${input.alias} (trace ${traceId})`,
        );
      }

      if (requestBytes > MAX_ARGUMENT_BYTES) {
        outcome = 'invalid';
        errorCode = 'invalid_params';
        sanitizedError = 'Tool arguments exceed size limit';
        throw invalidParams('Tool arguments exceed size limit', traceId);
      }

      releaseGlobal = await this.globalSemaphore.acquire();
      releaseServer = await this.serverSemaphore(server.id).acquire();

      if (input.signal.aborted) {
        outcome = 'cancelled';
        errorCode = 'cancelled';
        sanitizedError = 'Request cancelled';
        throw new McpError(ErrorCode.ConnectionClosed, `Request cancelled (trace ${traceId})`);
      }

      this.upstreamAcquisitions += 1;
      const upstreamStart = performance.now();
      const client = await this.upstreams.getClient(input.sessionId, server);
      const result = await client.callTool(
        {
          name: tool.originalName,
          arguments: args,
        },
        undefined,
        {
          signal: input.signal,
          timeout: server.timeoutMs,
        },
      );
      upstreamMs = Math.round(performance.now() - upstreamStart);

      const callResult = result as CallToolResult;
      responseBytes = Buffer.byteLength(JSON.stringify(callResult), 'utf8');
      if (callResult.isError) {
        outcome = 'tool_error';
        errorCode = 'tool_error';
        sanitizedError = 'Tool returned isError';
      } else {
        outcome = 'success';
      }
      return callResult;
    } catch (error) {
      if (outcome === 'invalid' || outcome === 'denied') {
        throw error;
      }
      const mapped = mapUpstreamError(error, traceId);
      outcome = mapped.outcome;
      errorCode = mapped.outcome;
      sanitizedError =
        error instanceof Error
          ? error.message.replace(/\s+/g, ' ').slice(0, 240)
          : 'upstream error';
      if (mapped.mcpError) {
        throw mapped.mcpError;
      }
      throw error;
    } finally {
      releaseServer?.();
      releaseGlobal?.();
      this.emit({
        traceId,
        clientKeyId: input.clientKeyId,
        serverId,
        toolId,
        aliasSnapshot: input.alias,
        source,
        outcome,
        startedAt,
        durationMs: Math.round(performance.now() - wallStart),
        upstreamMs,
        requestBytes,
        responseBytes,
        errorCode,
        sanitizedError,
        payloadCaptured: false,
        configVersion: snapshot.version,
      });
    }
  }
}
