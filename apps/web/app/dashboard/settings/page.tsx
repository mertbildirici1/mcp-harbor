'use client';

import { useEffect, useState } from 'react';
import { useDashboard } from '../../../components/dashboard-provider';
import { Button, EmptyState, LoadingState, PageHeader, Panel } from '../../../components/ui';
import { api, ApiError, formatWhen } from '../../../lib/api';
import type { TelemetryStatus } from '../../../lib/types';

interface SettingsPayload {
  telemetry: {
    capturePayloads: boolean;
    retentionDays: number;
    payloadRetentionHours: number;
  };
  limits: {
    maxBodyBytes: number;
    maxSessions: number;
    maxConcurrentCalls: number;
    maxConcurrentCallsPerServer: number;
  };
  telemetryStatus: TelemetryStatus;
  localOpenUi?: boolean;
}

interface AuditEvent {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: string;
}

const clientConfig = `{
  "mcpServers": {
    "harbor": {
      "url": "http://127.0.0.1:8080/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_HARBOR_KEY"
      }
    }
  }
}`;

export default function SettingsPage() {
  const { tick, setTelemetry } = useDashboard();
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [health, setHealth] = useState<{ status: string; version: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [settingsRes, auditRes, healthRes] = await Promise.all([
          api<SettingsPayload>('/api/v1/settings'),
          api<{ events: AuditEvent[] }>('/api/v1/audit'),
          api<{ status: string; version: string }>('/api/v1/healthz'),
        ]);
        if (cancelled) return;
        setSettings(settingsRes);
        setAudit(auditRes.events.slice(0, 30));
        setHealth(healthRes);
        setTelemetry(settingsRes.telemetryStatus);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Failed to load settings');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tick, setTelemetry]);

  if (!settings && !error) return <LoadingState label="Loading settings…" />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Retention, limits, connection instructions, audit, and health."
      />

      {error ? <p className="text-sm text-rose-700">{error}</p> : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <h2 className="font-display text-xl">Telemetry</h2>
          {settings ? (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt>Payload capture</dt>
                <dd>{settings.telemetry.capturePayloads ? 'on' : 'off (default)'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Retention</dt>
                <dd>{settings.telemetry.retentionDays} days</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Payload retention</dt>
                <dd>{settings.telemetry.payloadRetentionHours} hours</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Dropped events</dt>
                <dd>{settings.telemetryStatus.droppedEvents}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Last flush</dt>
                <dd>{formatWhen(settings.telemetryStatus.lastFlushAt)}</dd>
              </div>
            </dl>
          ) : (
            <EmptyState title="Unavailable" body="Could not load settings." />
          )}
        </Panel>

        <Panel>
          <h2 className="font-display text-xl">Limits & health</h2>
          {settings ? (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt>Local open UI</dt>
                <dd>{settings.localOpenUi === false ? 'off' : 'on (loopback)'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Max body</dt>
                <dd>{settings.limits.maxBodyBytes} bytes</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Max sessions</dt>
                <dd>{settings.limits.maxSessions}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Concurrent calls</dt>
                <dd>
                  {settings.limits.maxConcurrentCalls} / server{' '}
                  {settings.limits.maxConcurrentCallsPerServer}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Gateway</dt>
                <dd>
                  {health?.status ?? '—'} · v{health?.version ?? '—'}
                </dd>
              </div>
            </dl>
          ) : null}
        </Panel>
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl">MCP client config</h2>
          <Button
            variant="secondary"
            onClick={() => void navigator.clipboard.writeText(clientConfig)}
          >
            Copy
          </Button>
        </div>
        <p className="mt-2 text-sm text-harbor-deep/65">
          Replace <code className="font-mono">YOUR_HARBOR_KEY</code> with a key from Policies.
          Clients without bearer header support are not supported yet.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-2xl bg-harbor-navy p-4 text-xs text-harbor-mist">
          {clientConfig}
        </pre>
      </Panel>

      <Panel>
        <h2 className="font-display text-xl">Recent audit</h2>
        {audit.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No audit events" body="Operator mutations appear here." />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-harbor-navy/5 text-sm">
            {audit.map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">{event.action}</p>
                  <p className="font-mono text-xs text-harbor-deep/55">
                    {event.targetType}
                    {event.targetId ? ` · ${event.targetId.slice(0, 8)}` : ''}
                  </p>
                </div>
                <p className="text-xs text-harbor-deep/55">{formatWhen(event.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
