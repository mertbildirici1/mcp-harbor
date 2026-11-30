import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express from 'express';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createEchoServer } from '../../fixtures/echo/src/server.js';
import { createCalculatorServer } from '../../fixtures/calculator/src/server.js';
import { createSlowServer } from '../../fixtures/slow/src/server.js';
import { createFlakyServer } from '../../fixtures/flaky/src/server.js';

export async function listenPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address() as AddressInfo;
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function mount(
  app: express.Express,
  path: string,
  create: () => McpServer,
): Promise<void> {
  app.post(path, async (req, res) => {
    const server = create();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
  });
}

export async function startFixtureBundle(): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  await mount(app, '/echo/mcp', createEchoServer);
  await mount(app, '/calculator/mcp', createCalculatorServer);
  await mount(app, '/slow/mcp', createSlowServer);
  await mount(app, '/flaky/mcp', createFlakyServer);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}

export async function connectHarborClient(
  harborUrl: string,
  clientKey: string,
): Promise<{
  client: Client;
  transport: StreamableHTTPClientTransport;
  close: () => Promise<void>;
}> {
  const client = new Client({ name: 'harbor-integration-client', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${harborUrl}/mcp`), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${clientKey}`,
      },
    },
  });
  await client.connect(transport);
  return {
    client,
    transport,
    close: async () => {
      await client.close().catch(() => undefined);
      await transport.close().catch(() => undefined);
    },
  };
}
