import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { TelemetryQueue } from './queue.js';
import type { TelemetryStore } from './store.js';
import type { ToolCallEvent } from './types.js';

function apiError(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.status(status).send({
    code,
    message,
    traceId: randomUUID(),
  });
}

function serializeCall(event: ToolCallEvent) {
  return {
    id: event.id,
    traceId: event.traceId,
    clientKeyId: event.clientKeyId,
    serverId: event.serverId,
    toolId: event.toolId,
    alias: event.aliasSnapshot,
    source: event.source,
    outcome: event.outcome,
    startedAt: event.startedAt.toISOString(),
    durationMs: event.durationMs,
    upstreamMs: event.upstreamMs,
    requestBytes: event.requestBytes,
    responseBytes: event.responseBytes,
    errorCode: event.errorCode,
    sanitizedError: event.sanitizedError,
    payloadCaptured: event.payloadCaptured,
    configVersion: event.configVersion,
  };
}

function parseRange(raw: unknown): Date {
  const value = typeof raw === 'string' ? raw : '1h';
  const now = Date.now();
  switch (value) {
    case '15m':
      return new Date(now - 15 * 60_000);
    case '24h':
      return new Date(now - 24 * 60 * 60_000);
    case '7d':
      return new Date(now - 7 * 24 * 60 * 60_000);
    case '1h':
    default:
      return new Date(now - 60 * 60_000);
  }
}

export async function registerTelemetryRoutes(
  app: FastifyInstance,
  deps: {
    store: TelemetryStore;
    queue: TelemetryQueue;
    requireOperator: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  },
): Promise<void> {
  app.get('/api/v1/traffic', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;

    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(200).optional(),
        cursor: z.string().uuid().optional(),
        outcome: z.string().optional(),
        alias: z.string().optional(),
        serverId: z.string().uuid().optional(),
        toolId: z.string().uuid().optional(),
        clientKeyId: z.string().uuid().optional(),
        traceId: z.string().uuid().optional(),
        range: z.enum(['15m', '1h', '24h', '7d']).optional(),
      })
      .safeParse(request.query);

    if (!query.success) {
      return apiError(reply, 400, 'validation', query.error.message);
    }

    const filters: Parameters<TelemetryStore['listTraffic']>[0] = {
      since: parseRange(query.data.range),
    };
    if (query.data.limit !== undefined) filters.limit = query.data.limit;
    if (query.data.cursor !== undefined) filters.cursor = query.data.cursor;
    if (query.data.outcome !== undefined) filters.outcome = query.data.outcome;
    if (query.data.alias !== undefined) filters.alias = query.data.alias;
    if (query.data.serverId !== undefined) filters.serverId = query.data.serverId;
    if (query.data.toolId !== undefined) filters.toolId = query.data.toolId;
    if (query.data.clientKeyId !== undefined) filters.clientKeyId = query.data.clientKeyId;
    if (query.data.traceId !== undefined) filters.traceId = query.data.traceId;
    const result = deps.store.listTraffic(filters);

    return {
      items: result.items.map(serializeCall),
      nextCursor: result.nextCursor,
      telemetry: deps.store.status(deps.queue.depth),
    };
  });

  app.get('/api/v1/traffic/:id', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;
    const { id } = request.params as { id: string };
    const event = deps.store.getCall(id);
    if (!event) return apiError(reply, 404, 'not_found', 'Traffic event not found');
    return {
      call: serializeCall(event),
      payload: null,
      telemetry: deps.store.status(deps.queue.depth),
    };
  });

  app.get('/api/v1/metrics/overview', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;
    const query = z
      .object({ range: z.enum(['15m', '1h', '24h', '7d']).optional() })
      .safeParse(request.query);
    if (!query.success) return apiError(reply, 400, 'validation', query.error.message);

    const since = parseRange(query.data.range);
    const overview = deps.store.overview(since);
    const health = deps.store.latestHealthByServer();
    let healthyServers = 0;
    for (const check of health.values()) {
      if (check.status === 'healthy') healthyServers += 1;
    }

    return {
      range: query.data.range ?? '1h',
      ...overview,
      healthyServers,
      serversChecked: health.size,
      telemetry: deps.store.status(deps.queue.depth),
    };
  });

  app.get('/api/v1/metrics/timeseries', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;
    const query = z
      .object({
        range: z.enum(['15m', '1h', '24h', '7d']).optional(),
        bucketMs: z.coerce.number().int().min(1_000).max(3_600_000).optional(),
      })
      .safeParse(request.query);
    if (!query.success) return apiError(reply, 400, 'validation', query.error.message);

    const range = query.data.range ?? '1h';
    const since = parseRange(range);
    const defaultBucket =
      range === '15m' ? 60_000 : range === '1h' ? 60_000 : range === '24h' ? 900_000 : 3_600_000;
    return {
      range,
      buckets: deps.store.timeseries(since, query.data.bucketMs ?? defaultBucket),
      telemetry: deps.store.status(deps.queue.depth),
    };
  });

  app.get('/api/v1/metrics/tools', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;
    const query = z
      .object({ range: z.enum(['15m', '1h', '24h', '7d']).optional() })
      .safeParse(request.query);
    if (!query.success) return apiError(reply, 400, 'validation', query.error.message);
    return {
      range: query.data.range ?? '1h',
      tools: deps.store.toolsAggregate(parseRange(query.data.range)),
      telemetry: deps.store.status(deps.queue.depth),
    };
  });

  app.get('/api/v1/telemetry/status', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;
    return deps.store.status(deps.queue.depth);
  });
}
