import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { HarborConfig } from '@mcp-harbor/config';
import { createHarborApp } from '../../apps/gateway/src/app.js';
import { listenPort } from './helpers.js';

describe('local open UI (integration)', () => {
  let harbor: Awaited<ReturnType<typeof createHarborApp>>;
  let harborUrl: string;

  beforeAll(async () => {
    const port = await listenPort();
    const config = {
      listen: '127.0.0.1',
      port,
      databaseUrl: 'postgres://unused',
      allowedOrigins: ['http://127.0.0.1:3000'],
      allowedUpstreamOrigins: ['http://127.0.0.1:8090'],
      servers: [],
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
    await harbor.app.listen({ host: '127.0.0.1', port });
    harborUrl = `http://127.0.0.1:${port}`;
  }, 30_000);

  afterAll(async () => {
    await harbor?.shutdown();
  });

  it('issues a loopback operator session without a password', async () => {
    const mode = await fetch(`${harborUrl}/api/v1/auth/mode`);
    expect(mode.status).toBe(200);
    expect(await mode.json()).toMatchObject({ localOpenUi: true });

    const local = await fetch(`${harborUrl}/api/v1/auth/local`, { method: 'POST' });
    expect(local.status).toBe(200);
    const setCookie = local.headers.getSetCookie?.() ?? [];
    const cookieHeader = setCookie.map((value) => value.split(';')[0]).join('; ');
    expect(cookieHeader).toContain('harbor_session=');

    const me = await fetch(`${harborUrl}/api/v1/auth/me`, {
      headers: { cookie: cookieHeader },
    });
    expect(me.status).toBe(200);
    const body = (await me.json()) as { username: string };
    expect(body.username).toBeTruthy();
  });
});
