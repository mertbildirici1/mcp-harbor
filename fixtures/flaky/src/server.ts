import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

/** Shared across HTTP requests so sequences stay deterministic. */
let callCount = 0;

/**
 * Deterministic flaky fixture.
 * Call counter starts at 0. mode controls which call numbers fail.
 */
export function createFlakyServer(): McpServer {
  const server = new McpServer({
    name: 'harbor-fixture-flaky',
    version: '0.1.0',
  });

  server.tool(
    'flaky_call',
    'Deterministic failure sequence for tests. Synthetic fixture only.',
    {
      mode: z
        .enum(['succeed', 'tool_error', 'fail_every_other'])
        .default('fail_every_other')
        .describe('Failure mode'),
      reset: z.boolean().default(false).describe('Reset call counter before running'),
    },
    async ({ mode, reset }) => {
      if (reset) {
        callCount = 0;
      }
      callCount += 1;

      if (mode === 'succeed') {
        return {
          content: [{ type: 'text', text: JSON.stringify({ ok: true, callCount }) }],
        };
      }

      if (mode === 'tool_error') {
        return {
          content: [{ type: 'text', text: `tool error on call ${callCount}` }],
          isError: true,
        };
      }

      // fail_every_other: odd calls fail as tool errors
      if (callCount % 2 === 1) {
        return {
          content: [{ type: 'text', text: `deterministic failure on call ${callCount}` }],
          isError: true,
        };
      }

      return {
        content: [{ type: 'text', text: JSON.stringify({ ok: true, callCount }) }],
      };
    },
  );

  return server;
}
