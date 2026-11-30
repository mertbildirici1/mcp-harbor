import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { TelemetryQueue } from './queue.js';
import type { TelemetryStore } from './store.js';

const MAX_SUBSCRIBERS = 50;

export function registerTelemetrySse(
  app: FastifyInstance,
  deps: {
    queue: TelemetryQueue;
    store: TelemetryStore;
    requireOperator: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  },
): void {
  const subscribers = new Set<FastifyReply>();

  const broadcast = (payload: string) => {
    for (const reply of subscribers) {
      try {
        reply.raw.write(payload);
      } catch {
        subscribers.delete(reply);
      }
    }
  };

  deps.queue.on('event', () => {
    broadcast(
      `event: traffic\ndata: ${JSON.stringify({ type: 'invalidate', at: new Date().toISOString() })}\n\n`,
    );
  });

  deps.queue.on('dropped', () => {
    broadcast(
      `event: telemetry\ndata: ${JSON.stringify({ type: 'degraded', status: deps.store.status(deps.queue.depth) })}\n\n`,
    );
  });

  app.get('/api/v1/events', async (request, reply) => {
    const denied = await deps.requireOperator(request, reply);
    if (denied) return denied;

    if (subscribers.size >= MAX_SUBSCRIBERS) {
      return reply.status(503).send({
        code: 'sse_limit',
        message: 'Too many SSE subscribers',
        traceId: randomUUID(),
      });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    reply.raw.write(
      `event: hello\ndata: ${JSON.stringify({ status: deps.store.status(deps.queue.depth) })}\n\n`,
    );
    subscribers.add(reply);

    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        subscribers.delete(reply);
      }
    }, 15_000);
    heartbeat.unref?.();

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      subscribers.delete(reply);
    });
  });
}
