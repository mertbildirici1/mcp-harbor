export type TransportKind = 'streamable-http' | 'stdio';

export interface RegisteredServer {
  id: string;
  slug: string;
  displayName: string;
  transport: TransportKind;
  url?: string;
  command?: string;
  args: string[];
  enabled: boolean;
  timeoutMs: number;
  configVersion: number;
}

export interface RegisteredTool {
  id: string;
  serverId: string;
  serverSlug: string;
  originalName: string;
  alias: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown> | null;
  annotations?: Record<string, unknown> | null;
  schemaHash: string;
  enabled: boolean;
}

export interface RegistrySnapshot {
  version: number;
  stale: boolean;
  discoveredAt: string;
  servers: RegisteredServer[];
  toolsByAlias: Map<string, RegisteredTool>;
  tools: RegisteredTool[];
}

export interface UpstreamToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
}
