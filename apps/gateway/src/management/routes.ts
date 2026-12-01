import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CreateServerSchema } from '@mcp-harbor/contracts';
import type { HarborConfig } from '@mcp-harbor/config';
import type { SecurityStore } from '../auth/store.js';
import { LoginThrottle } from '../auth/throttle.js';
import { createCsrfToken, csrfCookieName, verifyCsrf } from '../auth/csrf.js';
import { isLoopbackAddress } from '../auth/loopback.js';
import { assertAllowedStdioCommand, assertSafeUpstreamUrl } from '../auth/ssrf.js';
import { randomToken } from '../crypto/tokens.js';
import type { ToolRegistry } from '../registry/registry.js';
import { refreshRegistry } from '../registry/discover.js';
import type { McpSessionManager } from '../mcp/sessions.js';
import type { ToolRouter } from '../mcp/router.js';
import type { TelemetryQueue } from '../telemetry/queue.js';
import { registerTelemetryRoutes } from '../telemetry/routes.js';
import { registerTelemetrySse } from '../telemetry/sse.js';
import type { TelemetryStore } from '../telemetry/store.js';

const SESSION_COOKIE = 'harbor_session';

function apiError(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.status(status).send({
    code,
    message,
    traceId: randomUUID(),
  });
}

function getSessionToken(request: FastifyRequest): string | undefined {
  const cookies = request.cookies as Record<string, string | undefined>;
  return cookies[SESSION_COOKIE];
}

export async function registerManagementRoutes(
  app: FastifyInstance,
  deps: {
    config: HarborConfig;
    store: SecurityStore;
    registry: ToolRegistry;
    sessions: McpSessionManager;
    router: ToolRouter;
    telemetryStore: TelemetryStore;
    telemetryQueue: TelemetryQueue;
    requireHttpsCookies?: boolean;
  },
): Promise<void> {
  const throttle = new LoginThrottle();
  const secure = deps.requireHttpsCookies ?? false;

  const requireOperator = async (request: FastifyRequest, reply: FastifyReply) => {
    const token = getSessionToken(request);
    if (!token) {
      return apiError(reply, 401, 'unauthenticated', 'Operator session required');
    }
    const resolved = deps.store.resolveSession(token);
    if (!resolved) {
      return apiError(reply, 401, 'unauthenticated', 'Invalid or expired session');
    }
    (request as FastifyRequest & { operatorId?: string }).operatorId = resolved.operator.id;

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      const cookies = request.cookies as Record<string, string | undefined>;
      const header = request.headers['x-csrf-token'];
      const headerToken = Array.isArray(header) ? header[0] : header;
      if (!verifyCsrf(cookies[csrfCookieName()], headerToken)) {
        return apiError(reply, 403, 'csrf', 'CSRF token missing or invalid');
      }
    }
    return undefined;
  };

  await registerTelemetryRoutes(app, {
    store: deps.telemetryStore,
    queue: deps.telemetryQueue,
    requireOperator,
  });
  registerTelemetrySse(app, {
    queue: deps.telemetryQueue,
    store: deps.telemetryStore,
    requireOperator,
  });

  const issueOperatorSession = async (
    reply: FastifyReply,
    operatorId: string,
    username: string,
    auditAction: string,
  ) => {
    const { token } = deps.store.createSession(operatorId);
    const csrf = createCsrfToken();
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
    });
    reply.setCookie(csrfCookieName(), csrf, {
      httpOnly: false,
      sameSite: 'lax',
      secure,
      path: '/',
    });
    deps.store.appendAudit({
      operatorId,
      action: auditAction,
      targetType: 'operator',
      targetId: operatorId,
    });
    return { id: operatorId, username, csrfToken: csrf };
  };

  const ensureLocalOperator = async () => {
    const existing = [...deps.store.operators.values()].find(
      (op) => op.username === 'local' || op.username === 'admin',
    );
    if (existing) return existing;
    return deps.store.createOperator('local', randomToken(32));
  };

  app.get('/api/v1/auth/mode', async () => ({
    localOpenUi: deps.config.localOpenUi,
    passwordLogin: true,
  }));

  app.post('/api/v1/auth/local', async (request, reply) => {
    if (!deps.config.localOpenUi) {
      return apiError(reply, 403, 'local_ui_disabled', 'Local open UI is disabled');
    }
    if (!isLoopbackAddress(request.ip)) {
      return apiError(reply, 403, 'loopback_only', 'Local open UI is limited to loopback clients');
    }
    const operator = await ensureLocalOperator();
    const session = await issueOperatorSession(reply, operator.id, operator.username, 'auth.local');
    return { mode: 'local' as const, ...session };
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const body = z
      .object({ username: z.string().min(1), password: z.string().min(1) })
      .safeParse(request.body);
    if (!body.success) {
      return apiError(reply, 400, 'validation', 'username and password required');
    }

    const key = `${request.ip}:${body.data.username}`;
    try {
      throttle.assertAllowed(key);
    } catch (error) {
      return apiError(reply, 429, 'rate_limited', (error as Error).message);
    }

    const operator = await deps.store.authenticateOperator(body.data.username, body.data.password);
    if (!operator) {
      throttle.recordFailure(key);
      return apiError(reply, 401, 'invalid_credentials', 'Invalid username or password');
    }

    throttle.recordSuccess(key);
    const session = await issueOperatorSession(reply, operator.id, operator.username, 'auth.login');
    return { username: session.username, csrfToken: session.csrfToken };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const token = getSessionToken(request);
    if (token) deps.store.revokeSession(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    reply.clearCookie(csrfCookieName(), { path: '/' });
    return { ok: true };
  });

  app.get('/api/v1/auth/me', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const token = getSessionToken(request)!;
    const resolved = deps.store.resolveSession(token)!;
    return { id: resolved.operator.id, username: resolved.operator.username };
  });

  app.get('/api/v1/servers', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    return {
      servers: deps.registry.listServers().map((server) => ({
        id: server.id,
        slug: server.slug,
        displayName: server.displayName,
        transport: server.transport,
        url: server.url ?? null,
        enabled: server.enabled,
        timeoutMs: server.timeoutMs,
      })),
    };
  });

  app.post('/api/v1/servers', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const parsed = CreateServerSchema.safeParse(request.body);
    if (!parsed.success) {
      return apiError(reply, 400, 'validation', parsed.error.message);
    }
    const input = parsed.data;
    if (input.transport === 'streamable-http' && input.url) {
      try {
        await assertSafeUpstreamUrl(input.url, deps.config.allowedUpstreamOrigins);
      } catch (error) {
        return apiError(reply, 400, 'ssrf', (error as Error).message);
      }
    }
    if (input.transport === 'stdio' && input.command) {
      try {
        assertAllowedStdioCommand(input.command);
      } catch (error) {
        return apiError(reply, 400, 'stdio_policy', (error as Error).message);
      }
    }

    const server = deps.registry.upsertServer({
      slug: input.slug,
      displayName: input.displayName,
      transport: input.transport,
      ...(input.url ? { url: input.url } : {}),
      ...(input.command ? { command: input.command } : {}),
      args: input.args,
      enabled: input.enabled,
      timeoutMs: input.timeoutMs,
    });
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'server.create',
      targetType: 'server',
      targetId: server.id,
      safeMetadata: { slug: server.slug, transport: server.transport },
    });
    return { server };
  });

  app.post('/api/v1/servers/:id/discover', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id } = request.params as { id: string };
    const server = deps.registry.listServers().find((entry) => entry.id === id);
    if (!server) return apiError(reply, 404, 'not_found', 'Server not found');
    const result = await refreshRegistry(deps.registry, deps.config, [server.slug]);
    return reply.status(result.ok ? 200 : 503).send(result);
  });

  app.put('/api/v1/servers/:id/secrets/:name', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id, name } = request.params as { id: string; name: string };
    const body = z.object({ value: z.string().min(1) }).safeParse(request.body);
    if (!body.success) return apiError(reply, 400, 'validation', 'value required');
    const server = deps.registry.listServers().find((entry) => entry.id === id);
    if (!server) return apiError(reply, 404, 'not_found', 'Server not found');
    deps.store.putSecret(server.id, name, body.data.value);
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'server.secret.put',
      targetType: 'server_secret',
      targetId: server.id,
      safeMetadata: { name },
    });
    return { ok: true };
  });

  app.delete('/api/v1/servers/:id/secrets/:name', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id, name } = request.params as { id: string; name: string };
    deps.store.deleteSecret(id, name);
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'server.secret.delete',
      targetType: 'server_secret',
      targetId: id,
      safeMetadata: { name },
    });
    return { ok: true };
  });

  app.get('/api/v1/tools', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const snapshot = deps.registry.getSnapshot();
    return {
      version: snapshot.version,
      stale: snapshot.stale,
      tools: deps.registry.listEnabledTools(),
    };
  });

  app.post('/api/v1/discover', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const result = await refreshRegistry(deps.registry, deps.config);
    return reply.status(result.ok ? 200 : 503).send(result);
  });

  app.get('/api/v1/client-keys', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    return {
      keys: [...deps.store.clientKeys.values()].map((key) => ({
        id: key.id,
        label: key.label,
        keyPrefix: key.keyPrefix,
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        revokedAt: key.revokedAt,
        lastUsedAt: key.lastUsedAt,
      })),
    };
  });

  app.post('/api/v1/client-keys', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const body = z.object({ label: z.string().min(1).max(80) }).safeParse(request.body);
    if (!body.success) return apiError(reply, 400, 'validation', 'label required');
    const created = deps.store.createClientKey(body.data.label);
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'client_key.create',
      targetType: 'client_key',
      targetId: created.record.id,
      safeMetadata: { label: created.record.label, prefix: created.record.keyPrefix },
    });
    return {
      id: created.record.id,
      label: created.record.label,
      keyPrefix: created.record.keyPrefix,
      key: created.plaintext,
    };
  });

  app.delete('/api/v1/client-keys/:id', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id } = request.params as { id: string };
    const revoked = deps.store.revokeClientKey(id);
    if (!revoked) return apiError(reply, 404, 'not_found', 'Client key not found');
    await deps.sessions.closeSessionsForClientKey(id);
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'client_key.revoke',
      targetType: 'client_key',
      targetId: id,
    });
    return { ok: true };
  });

  app.get('/api/v1/policies', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    return { policies: deps.store.listPolicies() };
  });

  app.post('/api/v1/policies', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const body = z
      .object({
        name: z.string().min(1),
        clientKeyId: z.string().uuid().nullable().optional(),
        serverId: z.string().uuid().nullable().optional(),
        toolId: z.string().uuid().nullable().optional(),
        effect: z.enum(['allow', 'deny']),
        enabled: z.boolean().default(true),
      })
      .safeParse(request.body);
    if (!body.success) return apiError(reply, 400, 'validation', body.error.message);
    const rule = deps.store.upsertPolicy({
      name: body.data.name,
      clientKeyId: body.data.clientKeyId ?? null,
      serverId: body.data.serverId ?? null,
      toolId: body.data.toolId ?? null,
      effect: body.data.effect,
      enabled: body.data.enabled,
    });
    deps.store.appendAudit({
      operatorId: (request as FastifyRequest & { operatorId?: string }).operatorId ?? null,
      action: 'policy.create',
      targetType: 'policy',
      targetId: rule.id,
      safeMetadata: { name: rule.name, effect: rule.effect },
    });
    return { policy: rule };
  });

  app.delete('/api/v1/policies/:id', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id } = request.params as { id: string };
    if (!deps.store.deletePolicy(id)) {
      return apiError(reply, 404, 'not_found', 'Policy not found');
    }
    return { ok: true };
  });

  app.get('/api/v1/audit', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    return {
      events: deps.store.audit
        .slice(-200)
        .reverse()
        .map((event) => ({
          ...event,
          createdAt:
            event.createdAt instanceof Date ? event.createdAt.toISOString() : event.createdAt,
        })),
    };
  });

  app.get('/api/v1/servers/:id/health', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const { id } = request.params as { id: string };
    const server = deps.registry.listServers().find((entry) => entry.id === id);
    if (!server) return apiError(reply, 404, 'not_found', 'Server not found');
    const latest = deps.telemetryStore.latestHealthByServer().get(id) ?? null;
    return {
      serverId: id,
      slug: server.slug,
      latest: latest
        ? {
            id: latest.id,
            checkedAt: latest.checkedAt.toISOString(),
            status: latest.status,
            latencyMs: latest.latencyMs,
            sanitizedError: latest.sanitizedError,
          }
        : null,
    };
  });

  app.get('/api/v1/settings', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    return {
      telemetry: deps.config.telemetry,
      limits: deps.config.limits,
      localOpenUi: deps.config.localOpenUi,
      telemetryStatus: deps.telemetryStore.status(deps.telemetryQueue.depth),
    };
  });

  app.post('/api/v1/playground/call', async (request, reply) => {
    const denied = await requireOperator(request, reply);
    if (denied) return denied;
    const body = z
      .object({
        alias: z.string().min(1),
        args: z.record(z.unknown()).optional(),
        clientKeyId: z.string().uuid(),
      })
      .safeParse(request.body);
    if (!body.success) return apiError(reply, 400, 'validation', body.error.message);

    const key = [...deps.store.clientKeys.values()].find(
      (entry) => entry.id === body.data.clientKeyId,
    );
    if (!key || key.revokedAt) {
      return apiError(reply, 400, 'invalid_key', 'Client key not found or revoked');
    }

    const sessionId = `playground:${randomUUID()}`;
    const controller = new AbortController();
    try {
      const result = await deps.router.callTool({
        alias: body.data.alias,
        args: body.data.args ?? {},
        sessionId,
        clientKeyId: key.id,
        signal: controller.signal,
        source: 'playground',
      });
      return { result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Playground call failed';
      return apiError(reply, 400, 'playground_error', message);
    }
  });
}
