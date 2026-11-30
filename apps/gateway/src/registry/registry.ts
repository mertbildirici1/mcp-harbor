import { createHash, randomUUID } from 'node:crypto';
import { generateToolAlias } from './alias.js';
import type {
  RegisteredServer,
  RegisteredTool,
  RegistrySnapshot,
  UpstreamToolDescriptor,
} from './types.js';

function schemaHash(schema: unknown): string {
  return createHash('sha256').update(JSON.stringify(schema ?? {})).digest('hex');
}

export class ToolRegistry {
  private snapshot: RegistrySnapshot = {
    version: 0,
    stale: false,
    discoveredAt: new Date(0).toISOString(),
    servers: [],
    toolsByAlias: new Map(),
    tools: [],
  };

  private servers = new Map<string, RegisteredServer>();

  getSnapshot(): RegistrySnapshot {
    return this.snapshot;
  }

  listServers(): RegisteredServer[] {
    return [...this.servers.values()];
  }

  getServerBySlug(slug: string): RegisteredServer | undefined {
    return [...this.servers.values()].find((server) => server.slug === slug);
  }

  getToolByAlias(alias: string): RegisteredTool | undefined {
    return this.snapshot.toolsByAlias.get(alias);
  }

  upsertServer(
    input: Omit<RegisteredServer, 'id' | 'configVersion'> & { id?: string },
  ): RegisteredServer {
    const existing = this.getServerBySlug(input.slug);
    const server: RegisteredServer = {
      id: existing?.id ?? input.id ?? randomUUID(),
      slug: input.slug,
      displayName: input.displayName,
      transport: input.transport,
      ...(input.url !== undefined ? { url: input.url } : {}),
      ...(input.command !== undefined ? { command: input.command } : {}),
      args: input.args,
      enabled: input.enabled,
      timeoutMs: input.timeoutMs,
      configVersion: (existing?.configVersion ?? 0) + 1,
    };
    this.servers.set(server.id, server);
    return server;
  }

  /**
   * Atomically replace tools for the given servers after a successful discovery.
   * On partial failure callers should markStale() and keep the previous snapshot.
   */
  replaceToolsForServers(
    serverTools: Array<{ server: RegisteredServer; tools: UpstreamToolDescriptor[] }>,
  ): RegistrySnapshot {
    const aliases = new Set<string>();
    const tools: RegisteredTool[] = [];

    for (const entry of serverTools) {
      for (const tool of entry.tools) {
        const alias = generateToolAlias(entry.server.slug, tool.name, aliases);
        aliases.add(alias);
        const inputSchema = (tool.inputSchema ?? {
          type: 'object',
          properties: {},
        }) as Record<string, unknown>;
        tools.push({
          id: randomUUID(),
          serverId: entry.server.id,
          serverSlug: entry.server.slug,
          originalName: tool.name,
          alias,
          ...(tool.description !== undefined ? { description: tool.description } : {}),
          inputSchema,
          outputSchema: tool.outputSchema ?? null,
          annotations: tool.annotations ?? null,
          schemaHash: schemaHash(inputSchema),
          enabled: entry.server.enabled,
        });
      }
    }

    this.snapshot = {
      version: this.snapshot.version + 1,
      stale: false,
      discoveredAt: new Date().toISOString(),
      servers: this.listServers(),
      toolsByAlias: new Map(tools.map((tool) => [tool.alias, tool])),
      tools,
    };

    return this.snapshot;
  }

  markStale(): void {
    this.snapshot = { ...this.snapshot, stale: true };
  }

  listEnabledTools(): RegisteredTool[] {
    return this.snapshot.tools.filter((tool) => tool.enabled);
  }
}
