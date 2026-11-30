CREATE TABLE IF NOT EXISTS "operators" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "username" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "disabled_at" timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "operator_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "operator_id" uuid NOT NULL REFERENCES "operators"("id"),
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "operator_sessions_operator_id_idx" ON "operator_sessions" ("operator_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "label" text NOT NULL,
  "key_prefix" text NOT NULL,
  "key_hash" text NOT NULL UNIQUE,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "expires_at" timestamptz,
  "revoked_at" timestamptz,
  "last_used_at" timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "servers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "display_name" text NOT NULL,
  "transport" text NOT NULL,
  "url" text,
  "command" text,
  "args" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "timeout_ms" integer DEFAULT 30000 NOT NULL,
  "config_version" integer DEFAULT 1 NOT NULL,
  "deleted_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "servers_slug_unique" ON "servers" ("slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "server_secrets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "server_id" uuid NOT NULL REFERENCES "servers"("id"),
  "name" text NOT NULL,
  "ciphertext" text NOT NULL,
  "nonce" text NOT NULL,
  "key_version" integer DEFAULT 1 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "server_secrets_server_name_unique" ON "server_secrets" ("server_id", "name");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tools" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "server_id" uuid NOT NULL REFERENCES "servers"("id"),
  "original_name" text NOT NULL,
  "alias" text NOT NULL UNIQUE,
  "description" text,
  "input_schema" jsonb NOT NULL,
  "output_schema" jsonb,
  "annotations" jsonb,
  "schema_hash" text NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "discovered_at" timestamptz DEFAULT now() NOT NULL,
  "removed_at" timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS "tools_server_original_unique" ON "tools" ("server_id", "original_name");
CREATE INDEX IF NOT EXISTS "tools_server_id_idx" ON "tools" ("server_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "client_key_id" uuid REFERENCES "client_keys"("id"),
  "server_id" uuid REFERENCES "servers"("id"),
  "tool_id" uuid REFERENCES "tools"("id"),
  "effect" text NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tool_calls" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "trace_id" text NOT NULL,
  "client_key_id" uuid REFERENCES "client_keys"("id"),
  "server_id" uuid REFERENCES "servers"("id"),
  "tool_id" uuid REFERENCES "tools"("id"),
  "alias_snapshot" text NOT NULL,
  "source" text NOT NULL,
  "outcome" text NOT NULL,
  "started_at" timestamptz NOT NULL,
  "duration_ms" integer NOT NULL,
  "upstream_ms" integer,
  "request_bytes" integer NOT NULL,
  "response_bytes" integer NOT NULL,
  "error_code" text,
  "sanitized_error" text,
  "payload_captured" boolean DEFAULT false NOT NULL,
  "config_version" integer NOT NULL
);
CREATE INDEX IF NOT EXISTS "tool_calls_started_at_id_idx" ON "tool_calls" ("started_at", "id");
CREATE INDEX IF NOT EXISTS "tool_calls_server_started_idx" ON "tool_calls" ("server_id", "started_at");
CREATE INDEX IF NOT EXISTS "tool_calls_tool_started_idx" ON "tool_calls" ("tool_id", "started_at");
CREATE INDEX IF NOT EXISTS "tool_calls_client_started_idx" ON "tool_calls" ("client_key_id", "started_at");
CREATE INDEX IF NOT EXISTS "tool_calls_outcome_started_idx" ON "tool_calls" ("outcome", "started_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "call_payloads" (
  "call_id" uuid PRIMARY KEY REFERENCES "tool_calls"("id"),
  "redacted_arguments" jsonb,
  "redacted_result" jsonb,
  "expires_at" timestamptz NOT NULL,
  "truncated" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "health_checks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "server_id" uuid NOT NULL REFERENCES "servers"("id"),
  "checked_at" timestamptz DEFAULT now() NOT NULL,
  "status" text NOT NULL,
  "latency_ms" integer,
  "sanitized_error" text
);
CREATE INDEX IF NOT EXISTS "health_checks_server_checked_idx" ON "health_checks" ("server_id", "checked_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "operator_id" uuid REFERENCES "operators"("id"),
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text,
  "safe_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "audit_events_created_at_idx" ON "audit_events" ("created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "settings" (
  "key" text PRIMARY KEY,
  "value" jsonb NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
