'use client';

import { useEffect, useState, type FormEvent } from 'react';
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
import { api, ApiError } from '../../../lib/api';
import type { ClientKeyRow, PolicyRow, ServerRow, ToolRow } from '../../../lib/types';

export default function PoliciesPage() {
  const { tick } = useDashboard();
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [keys, setKeys] = useState<ClientKeyRow[]>([]);
  const [servers, setServers] = useState<ServerRow[]>([]);
  const [tools, setTools] = useState<ToolRow[]>([]);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyLabel, setKeyLabel] = useState('operator-key');
  const [policyForm, setPolicyForm] = useState({
    name: '',
    effect: 'allow' as 'allow' | 'deny',
    clientKeyId: '',
    serverId: '',
    toolId: '',
  });

  async function load() {
    try {
      const [policyRes, keyRes, serverRes, toolRes] = await Promise.all([
        api<{ policies: PolicyRow[] }>('/api/v1/policies'),
        api<{ keys: ClientKeyRow[] }>('/api/v1/client-keys'),
        api<{ servers: ServerRow[] }>('/api/v1/servers'),
        api<{ tools: ToolRow[] }>('/api/v1/tools'),
      ]);
      setPolicies(policyRes.policies);
      setKeys(keyRes.keys);
      setServers(serverRes.servers);
      setTools(toolRes.tools);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load policies');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [tick]);

  async function createKey(event: FormEvent) {
    event.preventDefault();
    try {
      const created = await api<{ key: string }>('/api/v1/client-keys', {
        method: 'POST',
        json: { label: keyLabel },
      });
      setCreatedKey(created.key);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Key creation failed');
    }
  }

  async function revokeKey(id: string) {
    if (!confirm('Revoke this client key and close its sessions?')) return;
    await api(`/api/v1/client-keys/${id}`, { method: 'DELETE' });
    await load();
  }

  async function createPolicy(event: FormEvent) {
    event.preventDefault();
    try {
      await api('/api/v1/policies', {
        method: 'POST',
        json: {
          name: policyForm.name,
          effect: policyForm.effect,
          clientKeyId: policyForm.clientKeyId || null,
          serverId: policyForm.serverId || null,
          toolId: policyForm.toolId || null,
          enabled: true,
        },
      });
      setPolicyForm({ name: '', effect: 'allow', clientKeyId: '', serverId: '', toolId: '' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Policy create failed');
    }
  }

  async function deletePolicy(id: string) {
    await api(`/api/v1/policies/${id}`, { method: 'DELETE' });
    await load();
  }

  if (loading) return <LoadingState label="Loading policies…" />;
  if (error && policies.length === 0 && keys.length === 0) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Policies & keys"
        description="Default deny. Deny overrides allow. Keys are shown once at creation."
      />

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <h2 className="font-display text-xl">Client keys</h2>
          <form onSubmit={(event) => void createKey(event)} className="mt-4 flex flex-wrap gap-2">
            <input
              className={`${inputClass} max-w-xs`}
              value={keyLabel}
              onChange={(event) => setKeyLabel(event.target.value)}
              placeholder="Label"
              required
            />
            <Button type="submit">Create key</Button>
          </form>
          {createdKey ? (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="font-medium">Copy now — plaintext will not be shown again.</p>
              <code className="mt-2 block break-all font-mono text-xs">{createdKey}</code>
              <Button
                className="mt-2"
                variant="secondary"
                onClick={() => void navigator.clipboard.writeText(createdKey)}
              >
                Copy
              </Button>
            </div>
          ) : null}
          <ul className="mt-4 divide-y divide-harbor-navy/5">
            {keys.length === 0 ? (
              <EmptyState title="No keys" body="Create a scoped client key for MCP clients." />
            ) : (
              keys.map((key) => (
                <li key={key.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{key.label}</p>
                    <p className="font-mono text-xs text-harbor-deep/55">{key.keyPrefix}…</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      className={
                        key.revokedAt
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      }
                    >
                      {key.revokedAt ? 'revoked' : 'active'}
                    </Badge>
                    {!key.revokedAt ? (
                      <Button variant="danger" onClick={() => void revokeKey(key.id)}>
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))
            )}
          </ul>
        </Panel>

        <Panel>
          <h2 className="font-display text-xl">Policy rules</h2>
          <form onSubmit={(event) => void createPolicy(event)} className="mt-4 grid gap-3">
            <Field label="Name">
              <input
                className={inputClass}
                value={policyForm.name}
                onChange={(event) => setPolicyForm({ ...policyForm, name: event.target.value })}
                required
              />
            </Field>
            <Field label="Effect">
              <select
                className={inputClass}
                value={policyForm.effect}
                onChange={(event) =>
                  setPolicyForm({ ...policyForm, effect: event.target.value as 'allow' | 'deny' })
                }
              >
                <option value="allow">allow</option>
                <option value="deny">deny</option>
              </select>
            </Field>
            <Field label="Client key (optional)">
              <select
                className={inputClass}
                value={policyForm.clientKeyId}
                onChange={(event) =>
                  setPolicyForm({ ...policyForm, clientKeyId: event.target.value })
                }
              >
                <option value="">Any</option>
                {keys
                  .filter((key) => !key.revokedAt)
                  .map((key) => (
                    <option key={key.id} value={key.id}>
                      {key.label}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Server (optional)">
              <select
                className={inputClass}
                value={policyForm.serverId}
                onChange={(event) => setPolicyForm({ ...policyForm, serverId: event.target.value })}
              >
                <option value="">Any</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>
                    {server.slug}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tool (optional)">
              <select
                className={inputClass}
                value={policyForm.toolId}
                onChange={(event) => setPolicyForm({ ...policyForm, toolId: event.target.value })}
              >
                <option value="">Any</option>
                {tools.map((tool) => (
                  <option key={tool.id} value={tool.id}>
                    {tool.alias}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit">Add rule</Button>
          </form>
        </Panel>
      </div>

      <Panel className="overflow-x-auto p-0">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-harbor-navy/10 text-xs uppercase tracking-[0.14em] text-harbor-deep/50">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Effect</th>
              <th className="px-4 py-3">Scope</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {policies.map((policy) => (
              <tr key={policy.id} className="border-b border-harbor-navy/5 last:border-0">
                <td className="px-4 py-3">{policy.name}</td>
                <td className="px-4 py-3">
                  <Badge
                    className={
                      policy.effect === 'allow'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }
                  >
                    {policy.effect}
                  </Badge>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-harbor-deep/65">
                  key={policy.clientKeyId?.slice(0, 8) ?? '*'} server=
                  {policy.serverId?.slice(0, 8) ?? '*'} tool={policy.toolId?.slice(0, 8) ?? '*'}
                </td>
                <td className="px-4 py-3 text-right">
                  <Button variant="ghost" onClick={() => void deletePolicy(policy.id)}>
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
