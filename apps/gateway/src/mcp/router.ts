import { randomUUID } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import type { HarborConfig } from '@mcp-harbor/config';
import type { SecurityStore } from '../auth/store.js';
import { evaluatePolicy } from '../policy/engine.js';
import type { ToolRegistry } from '../registry/registry.js';
import { Semaphore } from './concurrency.js';
import { invalidParams, mapUpstreamError } from './errors.js';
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

  async callTool(input: {
    alias: string;
    args?: Record<string, unknown>;
    sessionId: string;
    clientKeyId: string;
    signal: AbortSignal;
  }): Promise<CallToolResult> {
    const traceId = randomUUID();
    const tool = this.registry.getToolByAlias(input.alias);
    if (!tool || !tool.enabled) {
      throw invalidParams(`Unknown or disabled tool: ${input.alias}`, traceId);
    }

    const decision = evaluatePolicy(this.store.listPolicies(), {
      clientKeyId: input.clientKeyId,
      serverId: tool.serverId,
      toolId: tool.id,
    });
    if (!decision.allowed) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        `Tool call denied: ${decision.reason} (trace ${traceId})`,
      );
    }

    const server = this.registry.listServers().find((entry) => entry.id === tool.serverId);
    if (!server || !server.enabled) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        `Upstream server unavailable for ${input.alias} (trace ${traceId})`,
      );
    }

    const args = input.args ?? {};
    const encoded = Buffer.byteLength(JSON.stringify(args), 'utf8');
    if (encoded > MAX_ARGUMENT_BYTES) {
      throw invalidParams('Tool arguments exceed size limit', traceId);
    }

    const releaseGlobal = await this.globalSemaphore.acquire();
    const releaseServer = await this.serverSemaphore(server.id).acquire();

    try {
      if (input.signal.aborted) {
        throw new McpError(ErrorCode.ConnectionClosed, `Request cancelled (trace ${traceId})`);
      }

      this.upstreamAcquisitions += 1;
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

      return result as CallToolResult;
    } catch (error) {
      const mapped = mapUpstreamError(error, traceId);
      if (mapped.mcpError) {
        throw mapped.mcpError;
      }
      throw error;
    } finally {
      releaseServer();
      releaseGlobal();
    }
  }
}
