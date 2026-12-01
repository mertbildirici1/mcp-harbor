import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerHealthRoutes } from './routes.js';
import type { HarborConfig } from '@mcp-harbor/config';

vi.mock('@mcp-harbor/db', () => ({
  checkDatabase: vi.fn(async () => true),
}));

import { checkDatabase } from '@mcp-harbor/db';

const baseConfig = {
  listen: '127.0.0.1',
  port: 8080,
  databaseUrl: 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
  allowedOrigins: ['http://localhost:3000'],
  allowedUpstreamOrigins: ['http://fixtures:8090'],
  servers: [],
  telemetry: {
    capturePayloads: false,
    retentionDays: 7,
    payloadRetentionHours: 24,
  },
  limits: {
    maxBodyBytes: 1_048_576,
    maxSessions: 100,
    maxConcurrentCalls: 100,
    maxConcurrentCallsPerServer: 10,
  },
  localOpenUi: true,
} satisfies HarborConfig;

describe('health routes', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
    vi.mocked(checkDatabase).mockResolvedValue(true);
  });

  it('returns liveness without database access', async () => {
    const app = Fastify();
    apps.push(app);
    await registerHealthRoutes(app, baseConfig);
    const response = await app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok',
      service: 'mcp-harbor-gateway',
    });
  });

  it('reports not ready when database is down', async () => {
    vi.mocked(checkDatabase).mockResolvedValue(false);
    const app = Fastify();
    apps.push(app);
    await registerHealthRoutes(app, baseConfig);
    const response = await app.inject({ method: 'GET', url: '/readyz' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      status: 'not_ready',
      checks: { database: 'fail', config: 'ok' },
    });
  });
});
