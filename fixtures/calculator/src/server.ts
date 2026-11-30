import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const FiniteNumber = z
  .number()
  .finite()
  .describe('Finite number');

export function createCalculatorServer(): McpServer {
  const server = new McpServer({
    name: 'harbor-fixture-calculator',
    version: '0.1.0',
  });

  server.tool(
    'add',
    'Adds two finite numbers. Synthetic fixture data only.',
    { a: FiniteNumber, b: FiniteNumber },
    async ({ a, b }) => ({
      content: [{ type: 'text', text: String(a + b) }],
    }),
  );

  server.tool(
    'multiply',
    'Multiplies two finite numbers. Synthetic fixture data only.',
    { a: FiniteNumber, b: FiniteNumber },
    async ({ a, b }) => ({
      content: [{ type: 'text', text: String(a * b) }],
    }),
  );

  return server;
}
