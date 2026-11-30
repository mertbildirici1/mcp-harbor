import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { HarborConfig } from '@mcp-harbor/config';
import { registerHealthRoutes } from './health/routes.js';
import { ToolRegistry } from './registry/registry.js';
import { refreshRegistry } from './registry/discover.js';
import { UpstreamConnectionManager } from './mcp/upstream.js';
import { ToolRouter } from './mcp/router.js';
import { McpSessionManager } from './mcp/sessions.js';
import { registerMcpRoutes } from './mcp/routes.js';

export interface HarborApp {
  app: FastifyInstance;
  registry: ToolRegistry;
  sessions: McpSessionManager;
  upstreams: UpstreamConnectionManager;
  refresh: (serverFilter?: string[]) => Promise<{ ok: boolean; errors: string[] }>;
  shutdown: () => Promise<void>;
}

export async function createHarborApp(config: HarborConfig): Promise<HarborApp> {
  const registry = new ToolRegistry();
  const upstreams = new UpstreamConnectionManager(config.allowedUpstreamOrigins);
  const router = new ToolRouter(registry, upstreams, config);
  const sessions = new McpSessionManager(
    registry,
    router,
    upstreams,
    config.limits.maxSessions,
    config.allowedOrigins,
  );

  for (const bootstrap of config.servers) {
    registry.upsertServer({
      slug: bootstrap.slug,
      displayName: bootstrap.slug,
      transport: bootstrap.transport,
      ...(bootstrap.url !== undefined ? { url: bootstrap.url } : {}),
      ...(bootstrap.command !== undefined ? { command: bootstrap.command } : {}),
      args: bootstrap.args ?? [],
      enabled: true,
      timeoutMs: bootstrap.timeoutMs ?? 30_000,
    });
  }

  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
    bodyLimit: config.limits.maxBodyBytes,
    requestTimeout: 120_000,
  });

  await app.register(cors, {
    origin: config.allowedOrigins,
    credentials: true,
  });

  await registerHealthRoutes(app, config);
  await registerMcpRoutes(app, sessions);

  app.get('/', async () => ({
    name: 'MCP Harbor Gateway',
    version: '0.1.0',
    mcp: '/mcp',
    milestone: 2,
  }));

  app.get('/api/v1/tools', async () => {
    const snapshot = registry.getSnapshot();
    return {
      version: snapshot.version,
      stale: snapshot.stale,
      discoveredAt: snapshot.discoveredAt,
      tools: registry.listEnabledTools().map((tool) => ({
        alias: tool.alias,
        originalName: tool.originalName,
        serverSlug: tool.serverSlug,
        description: tool.description ?? null,
      })),
    };
  });

  app.post('/api/v1/discover', async (_request, reply) => {
    const result = await refreshRegistry(registry, config);
    return reply.status(result.ok ? 200 : 503).send(result);
  });

  const refresh = async (serverFilter?: string[]) =>
    refreshRegistry(registry, config, serverFilter);

  const shutdown = async () => {
    await sessions.shutdown();
    await app.close();
  };

  return { app, registry, sessions, upstreams, refresh, shutdown };
}
