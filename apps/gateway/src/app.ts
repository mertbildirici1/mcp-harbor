import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import type { HarborConfig } from '@mcp-harbor/config';
import { registerHealthRoutes } from './health/routes.js';
import { ToolRegistry } from './registry/registry.js';
import { refreshRegistry } from './registry/discover.js';
import { UpstreamConnectionManager } from './mcp/upstream.js';
import { ToolRouter } from './mcp/router.js';
import { McpSessionManager } from './mcp/sessions.js';
import { registerMcpRoutes } from './mcp/routes.js';
import { SecurityStore } from './auth/store.js';
import { loadMasterKey } from './crypto/secrets.js';
import { registerManagementRoutes } from './management/routes.js';
import { assertSafeUpstreamUrl } from './auth/ssrf.js';
import { TelemetryStore } from './telemetry/store.js';
import { TelemetryQueue } from './telemetry/queue.js';
import { ServerHealthMonitor } from './telemetry/health.js';

export interface HarborApp {
  app: FastifyInstance;
  registry: ToolRegistry;
  sessions: McpSessionManager;
  upstreams: UpstreamConnectionManager;
  store: SecurityStore;
  router: ToolRouter;
  telemetryStore: TelemetryStore;
  telemetryQueue: TelemetryQueue;
  refresh: (serverFilter?: string[]) => Promise<{ ok: boolean; errors: string[] }>;
  shutdown: () => Promise<void>;
}

export async function createHarborApp(
  config: HarborConfig,
  options?: { store?: SecurityStore },
): Promise<HarborApp> {
  const masterKey = loadMasterKey(config.masterKeyPath);
  const store = options?.store ?? new SecurityStore(masterKey);
  const registry = new ToolRegistry();
  const upstreams = new UpstreamConnectionManager(config.allowedUpstreamOrigins);
  const telemetryStore = new TelemetryStore();
  const telemetryQueue = new TelemetryQueue(telemetryStore, {
    maxQueue: 10_000,
    flushIntervalMs: 1_000,
    flushBatchSize: 200,
  });
  const router = new ToolRouter(registry, upstreams, config, store, telemetryQueue);
  const sessions = new McpSessionManager(
    registry,
    router,
    upstreams,
    store,
    config.limits.maxSessions,
    config.allowedOrigins,
  );
  const healthMonitor = new ServerHealthMonitor(
    registry,
    telemetryStore,
    config.allowedUpstreamOrigins,
    30_000,
  );

  for (const bootstrap of config.servers) {
    if (bootstrap.transport === 'streamable-http' && bootstrap.url) {
      await assertSafeUpstreamUrl(bootstrap.url, config.allowedUpstreamOrigins);
    }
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

  await app.register(cookie);
  await app.register(cors, {
    origin: config.allowedOrigins,
    credentials: true,
  });

  await registerHealthRoutes(app, config);
  await registerMcpRoutes(app, sessions);
  await registerManagementRoutes(app, {
    config,
    store,
    registry,
    sessions,
    router,
    telemetryStore,
    telemetryQueue,
  });

  app.get('/', async () => ({
    name: 'MCP Harbor Gateway',
    version: '0.1.0',
    mcp: '/mcp',
    milestone: 4,
    auth: 'Bearer client key required for /mcp',
  }));

  const retentionMs = config.telemetry.retentionDays * 24 * 60 * 60 * 1000;
  const retentionTimer = setInterval(() => {
    telemetryStore.retain(retentionMs);
  }, 60_000);
  retentionTimer.unref?.();

  healthMonitor.start();

  const refresh = async (serverFilter?: string[]) =>
    refreshRegistry(registry, config, serverFilter);

  const shutdown = async () => {
    healthMonitor.stop();
    clearInterval(retentionTimer);
    await telemetryQueue.shutdown(2_000);
    await sessions.shutdown();
    await app.close();
  };

  return {
    app,
    registry,
    sessions,
    upstreams,
    store,
    router,
    telemetryStore,
    telemetryQueue,
    refresh,
    shutdown,
  };
}

/** Demo helper: create operator (optional), client key, allow-all for that key. */
export async function bootstrapDemoAccess(
  store: SecurityStore,
  options?: { username?: string; password?: string; keyLabel?: string },
): Promise<{ clientKey: string; username?: string }> {
  if (options?.username && options.password) {
    const existing = [...store.operators.values()].find((op) => op.username === options.username);
    if (!existing) {
      await store.createOperator(options.username, options.password);
    }
  }

  const key = store.createClientKey(options?.keyLabel ?? 'demo');
  store.upsertPolicy({
    name: 'demo-allow-all',
    clientKeyId: key.record.id,
    serverId: null,
    toolId: null,
    effect: 'allow',
    enabled: true,
  });
  return {
    clientKey: key.plaintext,
    ...(options?.username ? { username: options.username } : {}),
  };
}
