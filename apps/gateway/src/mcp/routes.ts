import type { FastifyInstance } from 'fastify';
import type { McpSessionManager } from './sessions.js';

/**
 * Downstream Streamable HTTP MCP endpoint.
 * Uses Fastify hijack so the official SDK transport owns the Node response.
 */
export async function registerMcpRoutes(
  app: FastifyInstance,
  sessions: McpSessionManager,
): Promise<void> {
  app.post('/mcp', async (request, reply) => {
    reply.hijack();
    await sessions.handlePost(request.raw, reply.raw, request.body);
  });

  app.get('/mcp', async (request, reply) => {
    reply.hijack();
    await sessions.handleGet(request.raw, reply.raw);
  });

  app.delete('/mcp', async (request, reply) => {
    reply.hijack();
    await sessions.handleDelete(request.raw, reply.raw);
  });
}
