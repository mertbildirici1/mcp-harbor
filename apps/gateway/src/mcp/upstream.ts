import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { RegisteredServer, UpstreamToolDescriptor } from '../registry/types.js';

export interface UpstreamConnection {
  client: Client;
  close: () => Promise<void>;
}

function assertAllowedHttpUrl(url: string, allowedOrigins: string[]): void {
  const parsed = new URL(url);
  const origin = parsed.origin;
  const ok = allowedOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === origin;
    } catch {
      return allowed === origin || url.startsWith(allowed);
    }
  });
  if (!ok) {
    throw new Error(`Upstream origin not allowlisted: ${origin}`);
  }
}

export async function connectUpstream(
  server: RegisteredServer,
  options: { allowedUpstreamOrigins: string[]; label: string },
): Promise<UpstreamConnection> {
  const client = new Client(
    { name: `harbor-upstream-${options.label}`, version: '0.1.0' },
    { capabilities: {} },
  );

  if (server.transport === 'streamable-http') {
    if (!server.url) {
      throw new Error(`Server ${server.slug} missing url`);
    }
    assertAllowedHttpUrl(server.url, options.allowedUpstreamOrigins);
    const transport = new StreamableHTTPClientTransport(
      new URL(server.url),
    ) as unknown as Transport;
    await client.connect(transport);
    return {
      client,
      close: async () => {
        await client.close().catch(() => undefined);
        await transport.close?.().catch(() => undefined);
      },
    };
  }

  if (!server.command) {
    throw new Error(`Server ${server.slug} missing command`);
  }

  const stdioTransport = new StdioClientTransport({
    command: server.command,
    args: server.args,
    stderr: 'pipe',
  });

  // Drain stderr separately so it never contaminates the protocol stream.
  const stderr = stdioTransport.stderr;
  if (stderr) {
    stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) {
        console.error(`[stdio:${server.slug}] ${text}`);
      }
    });
  }

  const transport = stdioTransport as unknown as Transport;
  await client.connect(transport);
  return {
    client,
    close: async () => {
      await client.close().catch(() => undefined);
      await transport.close().catch(() => undefined);
    },
  };
}

export async function discoverToolsFromServer(
  server: RegisteredServer,
  options: {
    allowedUpstreamOrigins: string[];
    timeoutMs?: number;
  },
): Promise<UpstreamToolDescriptor[]> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const connection = await connectUpstream(server, {
    allowedUpstreamOrigins: options.allowedUpstreamOrigins,
    label: `discover-${server.slug}`,
  });

  try {
    const tools: UpstreamToolDescriptor[] = [];
    let cursor: string | undefined;
    let pages = 0;
    const maxPages = 100;

    do {
      pages += 1;
      if (pages > maxPages) {
        throw new Error(`Discovery pagination exceeded ${maxPages} pages for ${server.slug}`);
      }

      const result = await connection.client.listTools(
        cursor ? { cursor } : {},
        { timeout: timeoutMs },
      );

      for (const tool of result.tools) {
        tools.push({
          name: tool.name,
          ...(tool.description !== undefined ? { description: tool.description } : {}),
          inputSchema: (tool.inputSchema ?? { type: 'object' }) as Record<string, unknown>,
          ...(tool.outputSchema
            ? { outputSchema: tool.outputSchema as Record<string, unknown> }
            : {}),
          ...(tool.annotations
            ? { annotations: tool.annotations as unknown as Record<string, unknown> }
            : {}),
        });
      }

      cursor = result.nextCursor;
    } while (cursor);

    return tools;
  } finally {
    await connection.close();
  }
}

/**
 * Owns per-session upstream clients (one client per session/server pair).
 */
export class UpstreamConnectionManager {
  private readonly connections = new Map<string, UpstreamConnection>();

  constructor(private readonly allowedUpstreamOrigins: string[]) {}

  private key(sessionId: string, serverId: string): string {
    return `${sessionId}::${serverId}`;
  }

  async getClient(sessionId: string, server: RegisteredServer): Promise<Client> {
    const key = this.key(sessionId, server.id);
    const existing = this.connections.get(key);
    if (existing) {
      return existing.client;
    }

    const connection = await connectUpstream(server, {
      allowedUpstreamOrigins: this.allowedUpstreamOrigins,
      label: `${sessionId.slice(0, 8)}-${server.slug}`,
    });
    this.connections.set(key, connection);
    return connection.client;
  }

  async closeSession(sessionId: string): Promise<void> {
    const prefix = `${sessionId}::`;
    const closing: Array<Promise<void>> = [];
    for (const [key, connection] of this.connections) {
      if (key.startsWith(prefix)) {
        closing.push(connection.close());
        this.connections.delete(key);
      }
    }
    await Promise.all(closing);
  }

  async closeAll(): Promise<void> {
    const closing = [...this.connections.values()].map((connection) => connection.close());
    this.connections.clear();
    await Promise.all(closing);
  }
}
