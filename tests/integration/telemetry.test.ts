import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { HarborConfig } from '@mcp-harbor/config';
import { bootstrapDemoAccess, createHarborApp } from '../../apps/gateway/src/app.js';
import { connectHarborClient, listenPort, startFixtureBundle } from './helpers.js';

describe('telemetry (integration)', () => {
  let fixtures: Awaited<ReturnType<typeof startFixtureBundle>>;
  let harbor: Awaited<ReturnType<typeof createHarborApp>>;
  let harborUrl: string;
  let clientKey: string;
  let csrfToken: string;
  let cookieHeader: string;

  beforeAll(async () => {
    fixtures = await startFixtureBundle();
    const port = await listenPort();
    const config = {
      listen: '127.0.0.1',
      port,
      databaseUrl: 'postgres://unused',
      allowedOrigins: ['http://127.0.0.1:3000'],
      allowedUpstreamOrigins: [fixtures.baseUrl],
      servers: [
        {
          slug: 'echo',
          transport: 'streamable-http' as const,
          url: `${fixtures.baseUrl}/echo/mcp`,
          timeoutMs: 10_000,
        },
        {
          slug: 'calculator',
          transport: 'streamable-http' as const,
          url: `${fixtures.baseUrl}/calculator/mcp`,
          timeoutMs: 10_000,
        },
      ],
      telemetry: {
        capturePayloads: false,
        retentionDays: 7,
        payloadRetentionHours: 24,
      },
      limits: {
        maxBodyBytes: 1_048_576,
        maxSessions: 10,
        maxConcurrentCalls: 10,
        maxConcurrentCallsPerServer: 5,
      },
    localOpenUi: true,
    } satisfies HarborConfig;

    harbor = await createHarborApp(config);
    expect((await harbor.refresh()).ok).toBe(true);
    const demo = await bootstrapDemoAccess(harbor.store, {
      username: 'admin',
      password: 'harbor-dev-change-me',
      keyLabel: 'telemetry-demo',
    });
    clientKey = demo.clientKey;

    const calcAdd = harbor.registry.getToolByAlias('calculator_add');
    expect(calcAdd).toBeTruthy();
    const key = harbor.store.verifyClientKey(clientKey)!;
    harbor.store.upsertPolicy({
      name: 'deny-calculator-add',
      clientKeyId: key.id,
      serverId: null,
      toolId: calcAdd!.id,
      effect: 'deny',
      enabled: true,
    });

    await harbor.app.listen({ host: '127.0.0.1', port });
    harborUrl = `http://127.0.0.1:${port}`;

    const login = await fetch(`${harborUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'harbor-dev-change-me' }),
    });
    expect(login.status).toBe(200);
    const loginBody = (await login.json()) as { csrfToken: string };
    csrfToken = loginBody.csrfToken;
    const setCookie = login.headers.getSetCookie?.() ?? [];
    cookieHeader = setCookie.map((value) => value.split(';')[0]).join('; ');
  }, 60_000);

  afterAll(async () => {
    await harbor?.shutdown();
    await fixtures?.close();
  });

  it('records success and denied outcomes with latency', async () => {
    const session = await connectHarborClient(harborUrl, clientKey);
    try {
      await session.client.callTool({
        name: 'echo_echo_text',
        arguments: { text: 'telemetry' },
      });
      await expect(
        session.client.callTool({
          name: 'calculator_add',
          arguments: { a: 1, b: 2 },
        }),
      ).rejects.toThrow();
    } finally {
      await session.close();
    }

    await harbor.telemetryQueue.flush();

    const traffic = await fetch(`${harborUrl}/api/v1/traffic?range=1h`, {
      headers: { cookie: cookieHeader },
    });
    expect(traffic.status).toBe(200);
    const body = (await traffic.json()) as {
      items: Array<{ alias: string; outcome: string; durationMs: number }>;
      telemetry: { droppedEvents: number };
    };
    const outcomes = body.items.map((item) => item.outcome);
    expect(outcomes).toContain('success');
    expect(outcomes).toContain('denied');
    expect(body.items.every((item) => Number.isFinite(item.durationMs))).toBe(true);

    const overview = await fetch(`${harborUrl}/api/v1/metrics/overview?range=1h`, {
      headers: { cookie: cookieHeader },
    });
    expect(overview.status).toBe(200);
    const metrics = (await overview.json()) as {
      totalCalls: number;
      success: number;
      denied: number;
      p95: number | null;
    };
    expect(metrics.totalCalls).toBeGreaterThanOrEqual(2);
    expect(metrics.success).toBeGreaterThanOrEqual(1);
    expect(metrics.denied).toBeGreaterThanOrEqual(1);
    expect(metrics.p95).not.toBeNull();
  });

  it('playground calls use the same router path and appear in traffic', async () => {
    const key = harbor.store.verifyClientKey(clientKey)!;
    const response = await fetch(`${harborUrl}/api/v1/playground/call`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader,
        'x-csrf-token': csrfToken,
      },
      body: JSON.stringify({
        alias: 'echo_echo_text',
        args: { text: 'from-playground' },
        clientKeyId: key.id,
      }),
    });
    expect(response.status).toBe(200);
    await harbor.telemetryQueue.flush();

    const traffic = await fetch(`${harborUrl}/api/v1/traffic?range=1h&alias=echo_echo_text`, {
      headers: { cookie: cookieHeader },
    });
    const body = (await traffic.json()) as {
      items: Array<{ source: string; outcome: string }>;
    };
    expect(
      body.items.some((item) => item.source === 'playground' && item.outcome === 'success'),
    ).toBe(true);
  });

  it('exposes degraded telemetry status after queue saturation', async () => {
    const tiny = harbor.telemetryStore;
    tiny.droppedEvents += 1;
    const status = await fetch(`${harborUrl}/api/v1/telemetry/status`, {
      headers: { cookie: cookieHeader },
    });
    expect(status.status).toBe(200);
    const body = (await status.json()) as { degraded: boolean; droppedEvents: number };
    expect(body.droppedEvents).toBeGreaterThan(0);
    expect(body.degraded).toBe(true);
  });
});
