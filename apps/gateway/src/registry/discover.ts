import type { HarborConfig } from '@mcp-harbor/config';
import { discoverToolsFromServer } from '../mcp/upstream.js';
import type { ToolRegistry } from './registry.js';
import type { RegisteredServer, UpstreamToolDescriptor } from './types.js';

export async function refreshRegistry(
  registry: ToolRegistry,
  config: HarborConfig,
  serverFilter?: string[],
): Promise<{ ok: boolean; errors: string[] }> {
  const servers = registry
    .listServers()
    .filter((server) => server.enabled)
    .filter((server) => !serverFilter || serverFilter.includes(server.slug));

  const collected: Array<{ server: RegisteredServer; tools: UpstreamToolDescriptor[] }> = [];
  const errors: string[] = [];

  for (const server of servers) {
    try {
      const tools = await discoverToolsFromServer(server, {
        allowedUpstreamOrigins: config.allowedUpstreamOrigins,
        timeoutMs: Math.min(server.timeoutMs, 30_000),
      });
      collected.push({ server, tools });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${server.slug}: ${message}`);
    }
  }

  if (errors.length > 0 && collected.length === 0) {
    registry.markStale();
    return { ok: false, errors };
  }

  // Keep previously discovered tools for servers that failed this refresh.
  if (errors.length > 0) {
    const failed = new Set(errors.map((entry) => entry.split(':')[0]));
    const previous = registry.getSnapshot().tools;
    for (const server of servers) {
      if (!failed.has(server.slug)) {
        continue;
      }
      const prior = previous.filter((tool) => tool.serverId === server.id);
      if (prior.length > 0) {
        collected.push({
          server,
          tools: prior.map((tool) => ({
            name: tool.originalName,
            ...(tool.description !== undefined ? { description: tool.description } : {}),
            inputSchema: tool.inputSchema,
            ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
            ...(tool.annotations ? { annotations: tool.annotations } : {}),
          })),
        });
      }
    }
    registry.replaceToolsForServers(collected);
    registry.markStale();
    return { ok: false, errors };
  }

  // Include tools only for refreshed servers; drop tools for servers not in this refresh set
  // when refreshing all servers. When filtering, merge with untouched servers.
  if (serverFilter && serverFilter.length > 0) {
    const untouched = registry
      .listServers()
      .filter((server) => !serverFilter.includes(server.slug));
    const previous = registry.getSnapshot().tools;
    for (const server of untouched) {
      const prior = previous.filter((tool) => tool.serverId === server.id);
      collected.push({
        server,
        tools: prior.map((tool) => ({
          name: tool.originalName,
          ...(tool.description !== undefined ? { description: tool.description } : {}),
          inputSchema: tool.inputSchema,
          ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
          ...(tool.annotations ? { annotations: tool.annotations } : {}),
        })),
      });
    }
  }

  registry.replaceToolsForServers(collected);
  return { ok: true, errors: [] };
}
