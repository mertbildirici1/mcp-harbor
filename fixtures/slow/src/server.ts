import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function createSlowServer(): McpServer {
  const server = new McpServer({
    name: 'harbor-fixture-slow',
    version: '0.1.0',
  });

  server.tool(
    'delay',
    'Waits a bounded delay then returns. Synthetic fixture for timeout/cancellation tests.',
    {
      ms: z.number().int().min(0).max(10_000).default(250).describe('Delay in milliseconds (max 10000)'),
      message: z.string().default('done').describe('Message to return after delay'),
    },
    async ({ ms, message }, extra) => {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        if (extra.signal.aborted) {
          return {
            content: [{ type: 'text', text: 'cancelled' }],
            isError: true,
          };
        }
        const remaining = deadline - Date.now();
        await new Promise((resolve) => setTimeout(resolve, Math.min(50, remaining)));
      }
      return {
        content: [{ type: 'text', text: message }],
      };
    },
  );

  return server;
}
