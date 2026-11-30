import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import type { ToolRegistry } from '../registry/registry.js';
import type { ToolRouter } from './router.js';

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export function createHarborMcpServer(deps: {
  registry: ToolRegistry;
  router: ToolRouter;
  sessionId: string;
}): Server {
  const server = new Server(
    { name: 'mcp-harbor', version: '0.1.0' },
    {
      capabilities: {
        tools: {
          listChanged: true,
        },
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async (request) => {
    const tools = deps.registry.listEnabledTools();
    const cursor = request.params?.cursor;
    const start = cursor ? Number.parseInt(cursor, 10) : 0;
    const safeStart = Number.isFinite(start) && start > 0 ? start : 0;
    const page = tools.slice(safeStart, safeStart + DEFAULT_PAGE_SIZE);
    const nextIndex = safeStart + page.length;
    const nextCursor = nextIndex < tools.length ? String(nextIndex) : undefined;

    return {
      tools: page.map((tool) => ({
        name: tool.alias,
        description: tool.description ?? `${tool.originalName} via ${tool.serverSlug}`,
        inputSchema: tool.inputSchema,
        ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
        ...(tool.annotations ? { annotations: tool.annotations } : {}),
      })),
      ...(nextCursor ? { nextCursor } : {}),
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const result = await deps.router.callTool({
      alias: request.params.name,
      ...(request.params.arguments
        ? { args: request.params.arguments as Record<string, unknown> }
        : {}),
      sessionId: deps.sessionId,
      signal: extra.signal,
    });
    return result as CallToolResult;
  });

  // Bound advertised page size for future callers; unused by SDK today.
  void MAX_PAGE_SIZE;

  return server;
}
