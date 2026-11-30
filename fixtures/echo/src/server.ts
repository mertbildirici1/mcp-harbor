import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function createEchoServer(): McpServer {
  const server = new McpServer({
    name: 'harbor-fixture-echo',
    version: '0.1.0',
  });

  server.tool(
    'echo_text',
    'Echoes the provided text. Synthetic fixture data only.',
    {
      text: z.string().describe('Text to echo'),
    },
    async ({ text }) => ({
      content: [{ type: 'text', text }],
    }),
  );

  server.tool(
    'get_fixture_info',
    'Returns metadata about this labeled demo fixture.',
    {},
    async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            fixture: 'echo',
            labeled: true,
            description: 'Deterministic local MCP Harbor fixture',
          }),
        },
      ],
    }),
  );

  return server;
}
