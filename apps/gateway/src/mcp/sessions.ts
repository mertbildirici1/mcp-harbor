import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import type { SecurityStore } from '../auth/store.js';
import type { ToolRegistry } from '../registry/registry.js';
import { createHarborMcpServer } from './harbor-server.js';
import type { ToolRouter } from './router.js';
import type { UpstreamConnectionManager } from './upstream.js';

interface SessionRecord {
  id: string;
  clientKeyId: string;
  transport: StreamableHTTPServerTransport;
  server: Server;
  lastSeenAt: number;
}

const IDLE_TTL_MS = 30 * 60 * 1000;

function extractBearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header || Array.isArray(header)) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export class McpSessionManager {
  private readonly sessions = new Map<string, SessionRecord>();
  private closed = false;
  private readonly janitor: NodeJS.Timeout;

  constructor(
    private readonly registry: ToolRegistry,
    private readonly router: ToolRouter,
    private readonly upstreams: UpstreamConnectionManager,
    private readonly store: SecurityStore,
    private readonly maxSessions: number,
    private readonly allowedOrigins: string[],
  ) {
    this.janitor = setInterval(() => {
      void this.expireIdleSessions();
    }, 60_000);
    this.janitor.unref?.();
  }

  private validateOrigin(req: IncomingMessage): boolean {
    const origin = req.headers.origin;
    if (!origin) return true;
    return this.allowedOrigins.includes(origin);
  }

  private authenticate(req: IncomingMessage): { clientKeyId: string } | { error: string; status: number } {
    const token = extractBearer(req);
    if (!token) {
      return { error: 'Missing Authorization Bearer client key', status: 401 };
    }
    const key = this.store.verifyClientKey(token);
    if (!key) {
      return { error: 'Invalid or revoked client key', status: 401 };
    }
    return { clientKeyId: key.id };
  }

  private async createSession(clientKeyId: string): Promise<SessionRecord> {
    if (this.sessions.size >= this.maxSessions) {
      throw new Error('Active MCP session limit reached');
    }

    const id = randomUUID();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => id,
    });

    const server = createHarborMcpServer({
      registry: this.registry,
      router: this.router,
      store: this.store,
      sessionId: id,
      clientKeyId,
    });

    const record: SessionRecord = {
      id,
      clientKeyId,
      transport,
      server,
      lastSeenAt: Date.now(),
    };

    transport.onclose = () => {
      void this.destroySession(id);
    };

    await server.connect(transport);
    this.sessions.set(id, record);
    return record;
  }

  async destroySession(sessionId: string): Promise<void> {
    const record = this.sessions.get(sessionId);
    if (!record) return;
    this.sessions.delete(sessionId);
    await this.upstreams.closeSession(sessionId);
    await record.transport.close().catch(() => undefined);
    await record.server.close().catch(() => undefined);
  }

  async closeSessionsForClientKey(clientKeyId: string): Promise<void> {
    const ids = [...this.sessions.values()]
      .filter((session) => session.clientKeyId === clientKeyId)
      .map((session) => session.id);
    await Promise.all(ids.map((id) => this.destroySession(id)));
  }

  private async expireIdleSessions(): Promise<void> {
    const now = Date.now();
    for (const [id, record] of this.sessions) {
      if (now - record.lastSeenAt > IDLE_TTL_MS) {
        await this.destroySession(id);
      }
    }
  }

  async handlePost(req: IncomingMessage, res: ServerResponse, body: unknown): Promise<void> {
    if (this.closed) {
      res.writeHead(503).end('Gateway shutting down');
      return;
    }
    if (!this.validateOrigin(req)) {
      res.writeHead(403).end('Origin not allowed');
      return;
    }

    const auth = this.authenticate(req);
    if ('error' in auth) {
      res.writeHead(auth.status).end(auth.error);
      return;
    }

    const sessionHeader = req.headers['mcp-session-id'];
    const sessionId = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader;

    try {
      if (sessionId && this.sessions.has(sessionId)) {
        const record = this.sessions.get(sessionId)!;
        if (record.clientKeyId !== auth.clientKeyId) {
          res.writeHead(403).end('Session ownership mismatch');
          return;
        }
        record.lastSeenAt = Date.now();
        await record.transport.handleRequest(req, res, body);
        return;
      }

      if (!sessionId && isInitializeRequest(body)) {
        const record = await this.createSession(auth.clientKeyId);
        record.lastSeenAt = Date.now();
        await record.transport.handleRequest(req, res, body);
        return;
      }

      res.writeHead(400).end('Invalid or missing MCP session');
    } catch (error) {
      console.error('MCP POST error', error);
      if (!res.headersSent) {
        res.writeHead(500).end('Internal server error');
      }
    }
  }

  async handleGet(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!this.validateOrigin(req)) {
      res.writeHead(403).end('Origin not allowed');
      return;
    }
    const auth = this.authenticate(req);
    if ('error' in auth) {
      res.writeHead(auth.status).end(auth.error);
      return;
    }
    const sessionHeader = req.headers['mcp-session-id'];
    const sessionId = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader;
    if (!sessionId || !this.sessions.has(sessionId)) {
      res.writeHead(400).end('Invalid or missing MCP session');
      return;
    }
    const record = this.sessions.get(sessionId)!;
    if (record.clientKeyId !== auth.clientKeyId) {
      res.writeHead(403).end('Session ownership mismatch');
      return;
    }
    record.lastSeenAt = Date.now();
    await record.transport.handleRequest(req, res);
  }

  async handleDelete(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!this.validateOrigin(req)) {
      res.writeHead(403).end('Origin not allowed');
      return;
    }
    const auth = this.authenticate(req);
    if ('error' in auth) {
      res.writeHead(auth.status).end(auth.error);
      return;
    }
    const sessionHeader = req.headers['mcp-session-id'];
    const sessionId = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader;
    if (!sessionId || !this.sessions.has(sessionId)) {
      res.writeHead(400).end('Invalid or missing MCP session');
      return;
    }
    const record = this.sessions.get(sessionId)!;
    if (record.clientKeyId !== auth.clientKeyId) {
      res.writeHead(403).end('Session ownership mismatch');
      return;
    }
    await record.transport.handleRequest(req, res);
    await this.destroySession(sessionId);
  }

  async shutdown(): Promise<void> {
    this.closed = true;
    clearInterval(this.janitor);
    const ids = [...this.sessions.keys()];
    await Promise.all(ids.map((id) => this.destroySession(id)));
    await this.upstreams.closeAll();
  }

  get activeSessions(): number {
    return this.sessions.size;
  }
}
