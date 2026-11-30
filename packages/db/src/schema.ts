import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const operators = pgTable('operators', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
});

export const operatorSessions = pgTable(
  'operator_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    operatorId: uuid('operator_id')
      .notNull()
      .references(() => operators.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [index('operator_sessions_operator_id_idx').on(table.operatorId)],
);

export const clientKeys = pgTable('client_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  label: text('label').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
});

export const servers = pgTable(
  'servers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull(),
    displayName: text('display_name').notNull(),
    transport: text('transport').notNull(),
    url: text('url'),
    command: text('command'),
    args: jsonb('args').$type<string[]>().default([]).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    timeoutMs: integer('timeout_ms').default(30_000).notNull(),
    configVersion: integer('config_version').default(1).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('servers_slug_unique').on(table.slug)],
);

export const serverSecrets = pgTable(
  'server_secrets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id),
    name: text('name').notNull(),
    ciphertext: text('ciphertext').notNull(),
    nonce: text('nonce').notNull(),
    keyVersion: integer('key_version').default(1).notNull(),
  },
  (table) => [uniqueIndex('server_secrets_server_name_unique').on(table.serverId, table.name)],
);

export const tools = pgTable(
  'tools',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id),
    originalName: text('original_name').notNull(),
    alias: text('alias').notNull().unique(),
    description: text('description'),
    inputSchema: jsonb('input_schema').$type<Record<string, unknown>>().notNull(),
    outputSchema: jsonb('output_schema').$type<Record<string, unknown> | null>(),
    annotations: jsonb('annotations').$type<Record<string, unknown> | null>(),
    schemaHash: text('schema_hash').notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow().notNull(),
    removedAt: timestamp('removed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('tools_server_original_unique').on(table.serverId, table.originalName),
    index('tools_server_id_idx').on(table.serverId),
  ],
);

export const policies = pgTable('policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  clientKeyId: uuid('client_key_id').references(() => clientKeys.id),
  serverId: uuid('server_id').references(() => servers.id),
  toolId: uuid('tool_id').references(() => tools.id),
  effect: text('effect').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const toolCalls = pgTable(
  'tool_calls',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    traceId: text('trace_id').notNull(),
    clientKeyId: uuid('client_key_id').references(() => clientKeys.id),
    serverId: uuid('server_id').references(() => servers.id),
    toolId: uuid('tool_id').references(() => tools.id),
    aliasSnapshot: text('alias_snapshot').notNull(),
    source: text('source').notNull(),
    outcome: text('outcome').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    durationMs: integer('duration_ms').notNull(),
    upstreamMs: integer('upstream_ms'),
    requestBytes: integer('request_bytes').notNull(),
    responseBytes: integer('response_bytes').notNull(),
    errorCode: text('error_code'),
    sanitizedError: text('sanitized_error'),
    payloadCaptured: boolean('payload_captured').default(false).notNull(),
    configVersion: integer('config_version').notNull(),
  },
  (table) => [
    index('tool_calls_started_at_id_idx').on(table.startedAt, table.id),
    index('tool_calls_server_started_idx').on(table.serverId, table.startedAt),
    index('tool_calls_tool_started_idx').on(table.toolId, table.startedAt),
    index('tool_calls_client_started_idx').on(table.clientKeyId, table.startedAt),
    index('tool_calls_outcome_started_idx').on(table.outcome, table.startedAt),
  ],
);

export const callPayloads = pgTable('call_payloads', {
  callId: uuid('call_id')
    .primaryKey()
    .references(() => toolCalls.id),
  redactedArguments: jsonb('redacted_arguments').$type<Record<string, unknown> | null>(),
  redactedResult: jsonb('redacted_result').$type<Record<string, unknown> | null>(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  truncated: boolean('truncated').default(false).notNull(),
});

export const healthChecks = pgTable(
  'health_checks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
    status: text('status').notNull(),
    latencyMs: integer('latency_ms'),
    sanitizedError: text('sanitized_error'),
  },
  (table) => [index('health_checks_server_checked_idx').on(table.serverId, table.checkedAt)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorId: uuid('operator_id').references(() => operators.id),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    safeMetadata: jsonb('safe_metadata').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_events_created_at_idx').on(table.createdAt)],
);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const schemaVersion = pgTable(
  'schema_migrations',
  {
    id: text('id').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.id] })],
);
