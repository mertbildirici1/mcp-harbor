import { z } from 'zod';

const ServerBootstrapSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9_]+$/),
  transport: z.enum(['streamable-http', 'stdio']),
  url: z.string().url().optional(),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  timeoutMs: z.number().int().positive().max(300_000).optional(),
});

export const HarborConfigSchema = z.object({
  listen: z.string().default('0.0.0.0'),
  port: z.coerce.number().int().min(1).max(65535).default(8080),
  databaseUrl: z.string().min(1),
  allowedOrigins: z.array(z.string().url()).default(['http://localhost:3000']),
  allowedUpstreamOrigins: z
    .array(z.string())
    .default(['http://fixtures:8090', 'http://127.0.0.1:8090']),
  masterKeyPath: z.string().optional(),
  /** Passwordless operator UI when the browser hits the gateway from loopback. */
  localOpenUi: z.boolean().default(true),
  servers: z.array(ServerBootstrapSchema).default([]),
  telemetry: z
    .object({
      capturePayloads: z.boolean().default(false),
      retentionDays: z.number().int().min(1).max(90).default(7),
      payloadRetentionHours: z.number().int().min(1).max(168).default(24),
    })
    .default({}),
  limits: z
    .object({
      maxBodyBytes: z.number().int().positive().default(1_048_576),
      maxSessions: z.number().int().positive().default(100),
      maxConcurrentCalls: z.number().int().positive().default(100),
      maxConcurrentCallsPerServer: z.number().int().positive().default(10),
    })
    .default({}),
});

export type HarborConfig = z.infer<typeof HarborConfigSchema>;

function parseBootstrapServers(env: NodeJS.ProcessEnv) {
  if (!env.HARBOR_BOOTSTRAP_SERVERS) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(env.HARBOR_BOOTSTRAP_SERVERS);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    throw new Error('HARBOR_BOOTSTRAP_SERVERS must be valid JSON array');
  }
}

function parseLocalOpenUi(env: NodeJS.ProcessEnv, listen: string): boolean {
  if (env.HARBOR_LOCAL_OPEN_UI === 'true') return true;
  if (env.HARBOR_LOCAL_OPEN_UI === 'false') return false;
  return listen === '127.0.0.1' || listen === '::1' || listen === 'localhost';
}

export function loadConfigFromEnv(env: NodeJS.ProcessEnv = process.env): HarborConfig {
  const listen = env.HARBOR_LISTEN ?? '127.0.0.1';
  const raw = {
    listen,
    port: env.HARBOR_PORT ?? '8080',
    databaseUrl: env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
    allowedOrigins: env.HARBOR_ALLOWED_ORIGINS
      ? env.HARBOR_ALLOWED_ORIGINS.split(',').map((s) => s.trim())
      : ['http://localhost:3000', 'http://127.0.0.1:3000'],
    allowedUpstreamOrigins: env.HARBOR_ALLOWED_UPSTREAM_ORIGINS
      ? env.HARBOR_ALLOWED_UPSTREAM_ORIGINS.split(',').map((s) => s.trim())
      : ['http://fixtures:8090', 'http://127.0.0.1:8090', 'http://localhost:8090'],
    masterKeyPath: env.HARBOR_MASTER_KEY_PATH,
    localOpenUi: parseLocalOpenUi(env, listen),
    servers: parseBootstrapServers(env),
    telemetry: {
      capturePayloads: env.HARBOR_CAPTURE_PAYLOADS === 'true',
      retentionDays: env.HARBOR_RETENTION_DAYS ? Number(env.HARBOR_RETENTION_DAYS) : 7,
      payloadRetentionHours: env.HARBOR_PAYLOAD_RETENTION_HOURS
        ? Number(env.HARBOR_PAYLOAD_RETENTION_HOURS)
        : 24,
    },
  };

  const parsed = HarborConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const messages = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'config'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid Harbor configuration: ${messages}`);
  }
  return parsed.data;
}
