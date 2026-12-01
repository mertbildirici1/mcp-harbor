import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { HarborConfig } from '@mcp-harbor/config';
import { bootstrapDemoAccess, createHarborApp } from '../../apps/gateway/src/app.js';
import { connectHarborClient, listenPort, startFixtureBundle } from './helpers.js';

describe('cancellation (integration)', () => {
  let fixtures: Awaited<ReturnType<typeof startFixtureBundle>>;
  let harbor: Awaited<ReturnType<typeof createHarborApp>>;
  let harborUrl: string;
  let clientKey: string;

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
          slug: 'slow',
          transport: 'streamable-http' as const,
          url: `${fixtures.baseUrl}/slow/mcp`,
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
    clientKey = (await bootstrapDemoAccess(harbor.store)).clientKey;
    await harbor.app.listen({ host: '127.0.0.1', port });
    harborUrl = `http://127.0.0.1:${port}`;
  }, 60_000);

  afterAll(async () => {
    await harbor?.shutdown();
    await fixtures?.close();
  });

  it('cancels an in-flight slow tool call via AbortSignal', async () => {
    const session = await connectHarborClient(harborUrl, clientKey);
    try {
      const controller = new AbortController();
      const pending = session.client.callTool(
        {
          name: 'slow_delay',
          arguments: { ms: 3000, message: 'should-cancel' },
        },
        undefined,
        { signal: controller.signal, timeout: 10_000 },
      );
      setTimeout(() => controller.abort(), 50);
      await expect(pending).rejects.toThrow();
    } finally {
      await session.close();
    }
  }, 30_000);
});
