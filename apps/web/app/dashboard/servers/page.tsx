'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useDashboard } from '../../../components/dashboard-provider';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
} from '../../../components/ui';
import { api, ApiError, formatDuration } from '../../../lib/api';
import type { ServerRow, ToolRow } from '../../../lib/types';

interface HealthPayload {
  latest: {
    status: string;
    latencyMs: number | null;
    checkedAt: string;
    sanitizedError: string | null;
  } | null;
}

export default function ServersPage() {
  const { tick } = useDashboard();
  const [servers, setServers] = useState<ServerRow[]>([]);
  const [tools, setTools] = useState<ToolRow[]>([]);
  const [health, setHealth] = useState<Record<string, HealthPayload['latest']>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [transport, setTransport] = useState<'all' | 'streamable-http' | 'stdio'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [form, setForm] = useState({
    slug: '',
    displayName: '',
    transport: 'streamable-http' as 'streamable-http' | 'stdio',
    url: 'http://127.0.0.1:8090/mcp',
    command: '',
    timeoutMs: 30000,
  });
  const [formError, setFormError] = useState<string | null>(null);

  async function load() {
    try {
      const [serverRes, toolRes] = await Promise.all([
        api<{ servers: ServerRow[] }>('/api/v1/servers'),
        api<{ tools: ToolRow[] }>('/api/v1/tools'),
      ]);
      setServers(serverRes.servers);
      setTools(toolRes.tools);
      const healthEntries = await Promise.all(
        serverRes.servers.map(async (server) => {
          try {
            const payload = await api<HealthPayload>(`/api/v1/servers/${server.id}/health`);
            return [server.id, payload.latest] as const;
          } catch {
            return [server.id, null] as const;
          }
        }),
      );
      setHealth(Object.fromEntries(healthEntries));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load servers');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [tick]);

  const filtered = useMemo(() => {
    return servers.filter((server) => {
      if (transport !== 'all' && server.transport !== transport) return false;
      const hay = `${server.slug} ${server.displayName}`.toLowerCase();
      return hay.includes(query.toLowerCase());
    });
  }, [servers, query, transport]);

  async function discover(id: string) {
    setBusyId(id);
    try {
      await api(`/api/v1/servers/${id}/discover`, { method: 'POST', json: {} });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Discover failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    try {
      await api('/api/v1/servers', {
        method: 'POST',
        json: {
          slug: form.slug,
          displayName: form.displayName || form.slug,
          transport: form.transport,
          ...(form.transport === 'streamable-http' ? { url: form.url } : { command: form.command }),
          enabled: true,
          timeoutMs: form.timeoutMs,
        },
      });
      setShowWizard(false);
      setForm({
        slug: '',
        displayName: '',
        transport: 'streamable-http',
        url: 'http://127.0.0.1:8090/mcp',
        command: '',
        timeoutMs: 30000,
      });
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Create failed');
    }
  }

  if (loading) return <LoadingState label="Loading servers…" />;
  if (error && servers.length === 0)
    return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Servers"
        description="Register upstream MCP servers, discover tools, and inspect health."
        actions={
          <Button onClick={() => setShowWizard((value) => !value)}>
            {showWizard ? 'Close wizard' : 'Add server'}
          </Button>
        }
      />

      {showWizard ? (
        <Panel>
          <h2 className="font-display text-xl">Add server</h2>
          <form
            onSubmit={(event) => void onCreate(event)}
            className="mt-4 grid gap-3 md:grid-cols-2"
          >
            <Field label="Slug">
              <input
                className={inputClass}
                value={form.slug}
                onChange={(event) => setForm({ ...form, slug: event.target.value })}
                pattern="[a-z0-9_]+"
                required
              />
            </Field>
            <Field label="Display name">
              <input
                className={inputClass}
                value={form.displayName}
                onChange={(event) => setForm({ ...form, displayName: event.target.value })}
              />
            </Field>
            <Field label="Transport">
              <select
                className={inputClass}
                value={form.transport}
                onChange={(event) =>
                  setForm({
                    ...form,
                    transport: event.target.value as 'streamable-http' | 'stdio',
                  })
                }
              >
                <option value="streamable-http">streamable-http</option>
                <option value="stdio">stdio (allowlisted)</option>
              </select>
            </Field>
            <Field label="Timeout (ms)">
              <input
                className={inputClass}
                type="number"
                min={1000}
                value={form.timeoutMs}
                onChange={(event) => setForm({ ...form, timeoutMs: Number(event.target.value) })}
              />
            </Field>
            {form.transport === 'streamable-http' ? (
              <Field label="URL" hint="Must match allowed upstream origins">
                <input
                  className={inputClass}
                  value={form.url}
                  onChange={(event) => setForm({ ...form, url: event.target.value })}
                  required
                />
              </Field>
            ) : (
              <Field label="Command" hint="Trusted template only">
                <input
                  className={inputClass}
                  value={form.command}
                  onChange={(event) => setForm({ ...form, command: event.target.value })}
                  required
                />
              </Field>
            )}
            <div className="flex items-end gap-2 md:col-span-2">
              <Button type="submit">Save server</Button>
              {formError ? <p className="text-sm text-rose-700">{formError}</p> : null}
            </div>
          </form>
        </Panel>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder="Search servers"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          className={`${inputClass} max-w-[180px]`}
          value={transport}
          onChange={(event) => setTransport(event.target.value as typeof transport)}
        >
          <option value="all">All transports</option>
          <option value="streamable-http">HTTP</option>
          <option value="stdio">stdio</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No servers" body="Add a fixture server or bootstrap via make demo." />
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-harbor-navy/10 text-xs uppercase tracking-[0.14em] text-harbor-deep/50">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Transport</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">Tools</th>
                <th className="px-4 py-3">Latency</th>
                <th className="px-4 py-3">Enabled</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((server) => {
                const check = health[server.id];
                const toolCount = tools.filter((tool) => tool.serverId === server.id).length;
                return (
                  <tr key={server.id} className="border-b border-harbor-navy/5 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{server.displayName}</p>
                      <p className="font-mono text-xs text-harbor-deep/55">{server.slug}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{server.transport}</td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          check?.status === 'healthy'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : check?.status === 'unhealthy'
                              ? 'border-rose-200 bg-rose-50 text-rose-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                        }
                      >
                        {check?.status ?? 'unknown'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{toolCount}</td>
                    <td className="px-4 py-3">{formatDuration(check?.latencyMs ?? null)}</td>
                    <td className="px-4 py-3">{server.enabled ? 'yes' : 'no'}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        disabled={busyId === server.id}
                        onClick={() => void discover(server.id)}
                      >
                        {busyId === server.id ? 'Discovering…' : 'Discover'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
