import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { HarborConfig } from '@mcp-harbor/config';
import { bootstrapDemoAccess, createHarborApp } from '../../apps/gateway/src/app.js';
import { connectHarborClient, listenPort, startFixtureBundle } from './helpers.js';

describe('policy deny (integration)', () => {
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
    const demo = await bootstrapDemoAccess(harbor.store);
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
  }, 60_000);

  afterAll(async () => {
    await harbor?.shutdown();
    await fixtures?.close();
  });

  it('denies blocked tools before upstream acquisition', async () => {
    const before = harbor.router.upstreamAcquisitions;
    const session = await connectHarborClient(harborUrl, clientKey);
    try {
      const listed = await session.client.listTools();
      const names = listed.tools.map((tool) => tool.name);
      expect(names).toContain('echo_echo_text');
      expect(names).not.toContain('calculator_add');

      await expect(
        session.client.callTool({
          name: 'calculator_add',
          arguments: { a: 1, b: 1 },
        }),
      ).rejects.toThrow(/denied/i);

      expect(harbor.router.upstreamAcquisitions).toBe(before);
    } finally {
      await session.close();
    }
  }, 30_000);

  it('rejects missing client keys', async () => {
    const response = await fetch(`${harborUrl}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'no-key', version: '0' },
        },
      }),
    });
    expect(response.status).toBe(401);
  });
});
