import { z } from 'zod';

export const ServerSlugSchema = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[a-z0-9_]+$/, 'slug must match [a-z0-9_]+');

export const TransportSchema = z.enum(['streamable-http', 'stdio']);

export const CreateServerSchema = z
  .object({
    slug: ServerSlugSchema,
    displayName: z.string().min(1).max(120),
    transport: TransportSchema,
    url: z.string().url().optional(),
    command: z.string().min(1).optional(),
    args: z.array(z.string()).default([]),
    enabled: z.boolean().default(true),
    timeoutMs: z.number().int().min(1000).max(300_000).default(30_000),
  })
  .superRefine((value, ctx) => {
    if (value.transport === 'streamable-http' && !value.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'url is required for streamable-http transport',
        path: ['url'],
      });
    }
    if (value.transport === 'stdio' && !value.command) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'command is required for stdio transport',
        path: ['command'],
      });
    }
  });

export type CreateServerInput = z.infer<typeof CreateServerSchema>;

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  traceId: z.string(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;

export const HealthzSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  version: z.string(),
  uptimeSeconds: z.number(),
});

export const ReadyzSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  checks: z.object({
    database: z.enum(['ok', 'fail']),
    config: z.enum(['ok', 'fail']),
  }),
});

export type Healthz = z.infer<typeof HealthzSchema>;
export type Readyz = z.infer<typeof ReadyzSchema>;

export const PolicyEffectSchema = z.enum(['allow', 'deny']);

export const CallOutcomeSchema = z.enum([
  'success',
  'denied',
  'invalid',
  'timeout',
  'cancelled',
  'upstream_unavailable',
  'tool_error',
]);

export type CallOutcome = z.infer<typeof CallOutcomeSchema>;
