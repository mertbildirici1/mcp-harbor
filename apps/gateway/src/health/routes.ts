import type { FastifyInstance } from 'fastify';
import { checkDatabase } from '@mcp-harbor/db';
import type { HarborConfig } from '@mcp-harbor/config';

const startedAt = Date.now();
const VERSION = '0.1.0';

export async function registerHealthRoutes(
  app: FastifyInstance,
  config: HarborConfig,
): Promise<void> {
  app.get('/healthz', async () => ({
    status: 'ok' as const,
    service: 'mcp-harbor-gateway',
    version: VERSION,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  }));

  app.get('/api/v1/healthz', async () => ({
    status: 'ok' as const,
    service: 'mcp-harbor-gateway',
    version: VERSION,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  }));

  app.get('/readyz', async (_request, reply) => {
    const databaseOk = await checkDatabase(config.databaseUrl);
    const configOk = config.allowedOrigins.length > 0;
    const ready = databaseOk && configOk;

    const body = {
      status: ready ? ('ready' as const) : ('not_ready' as const),
      checks: {
        database: databaseOk ? ('ok' as const) : ('fail' as const),
        config: configOk ? ('ok' as const) : ('fail' as const),
      },
    };

    return reply.status(ready ? 200 : 503).send(body);
  });

  app.get('/api/v1/readyz', async (_request, reply) => {
    const databaseOk = await checkDatabase(config.databaseUrl);
    const configOk = config.allowedOrigins.length > 0;
    const ready = databaseOk && configOk;

    const body = {
      status: ready ? ('ready' as const) : ('not_ready' as const),
      checks: {
        database: databaseOk ? ('ok' as const) : ('fail' as const),
        config: configOk ? ('ok' as const) : ('fail' as const),
      },
    };

    return reply.status(ready ? 200 : 503).send(body);
  });
}
