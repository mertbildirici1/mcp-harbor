import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createEchoServer } from '@mcp-harbor/fixture-echo';
import { createCalculatorServer } from '@mcp-harbor/fixture-calculator';
import { createSlowServer } from '@mcp-harbor/fixture-slow';
import { createFlakyServer } from '@mcp-harbor/fixture-flaky';
import express from 'express';

const port = Number(process.env.PORT ?? 8090);

type Factory = () => McpServer;

const mounts: Array<{ path: string; name: string; create: Factory }> = [
  { path: '/mcp', name: 'echo', create: createEchoServer },
  { path: '/echo/mcp', name: 'echo', create: createEchoServer },
  { path: '/calculator/mcp', name: 'calculator', create: createCalculatorServer },
  { path: '/slow/mcp', name: 'slow', create: createSlowServer },
  { path: '/flaky/mcp', name: 'flaky', create: createFlakyServer },
];

async function handleMcp(
  create: Factory,
  req: express.Request,
  res: express.Response,
): Promise<void> {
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
}

async function main() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', (_req, res) => {
    res.json({
      status: 'ok',
      fixtures: ['echo', 'calculator', 'slow', 'flaky'],
      labeled: true,
    });
  });

  for (const mount of mounts) {
    app.post(mount.path, async (req, res) => {
      try {
        await handleMcp(mount.create, req, res);
      } catch (error) {
        console.error(`fixture ${mount.name} error`, error);
        if (!res.headersSent) {
          res.status(500).json({
            jsonrpc: '2.0',
            error: { code: -32603, message: 'Internal server error' },
            id: null,
          });
        }
      }
    });

    app.get(mount.path, (_req, res) => {
      res.status(405).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Method not allowed.' },
        id: null,
      });
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`fixtures runner listening on ${port}`);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
