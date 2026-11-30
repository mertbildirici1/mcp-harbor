'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDashboard } from '../../../components/dashboard-provider';
import {
  Button,
  EmptyState,
  Field,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
} from '../../../components/ui';
import { api, ApiError, formatDuration } from '../../../lib/api';
import type { ClientKeyRow, ToolRow } from '../../../lib/types';

function simpleFields(schema: Record<string, unknown>): Array<{
  name: string;
  type: string;
  required: boolean;
}> {
  const properties =
    schema.properties && typeof schema.properties === 'object'
      ? (schema.properties as Record<string, { type?: string }>)
      : {};
  const required = Array.isArray(schema.required)
    ? schema.required.filter((item): item is string => typeof item === 'string')
    : [];
  return Object.entries(properties).map(([name, def]) => ({
    name,
    type: typeof def.type === 'string' ? def.type : 'string',
    required: required.includes(name),
  }));
}

function PlaygroundInner() {
  const params = useSearchParams();
  const { tick } = useDashboard();
  const [tools, setTools] = useState<ToolRow[]>([]);
  const [keys, setKeys] = useState<ClientKeyRow[]>([]);
  const [alias, setAlias] = useState(params.get('alias') ?? '');
  const [clientKeyId, setClientKeyId] = useState('');
  const [mode, setMode] = useState<'form' | 'raw'>('form');
  const [rawJson, setRawJson] = useState('{}');
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [durationMs, setDurationMs] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [toolRes, keyRes] = await Promise.all([
        api<{ tools: ToolRow[] }>('/api/v1/tools'),
        api<{ keys: ClientKeyRow[] }>('/api/v1/client-keys'),
      ]);
      if (cancelled) return;
      const enabled = toolRes.tools.filter((tool) => tool.enabled);
      setTools(enabled);
      const active = keyRes.keys.filter((key) => !key.revokedAt);
      setKeys(active);
      setClientKeyId((current) => current || active[0]?.id || '');
      setAlias((current) => current || params.get('alias') || enabled[0]?.alias || '');
    })();
    return () => {
      cancelled = true;
    };
  }, [tick, params]);

  const selected = useMemo(
    () => tools.find((tool) => tool.alias === alias) ?? null,
    [tools, alias],
  );
  const fields = useMemo(() => (selected ? simpleFields(selected.inputSchema) : []), [selected]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected || !clientKeyId) return;

    let args: Record<string, unknown> = {};
    try {
      if (mode === 'raw') {
        args = JSON.parse(rawJson) as Record<string, unknown>;
      } else {
        for (const field of fields) {
          const raw = values[field.name] ?? '';
          if (!raw && field.required) throw new Error(`${field.name} is required`);
          if (!raw) continue;
          if (field.type === 'number' || field.type === 'integer') args[field.name] = Number(raw);
          else if (field.type === 'boolean') args[field.name] = raw === 'true';
          else args[field.name] = raw;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid arguments');
      return;
    }

    const confirmed = confirm(
      `Invoke ${selected.alias} with the selected client key policy?\nThis uses the same router path as MCP clients.`,
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setResult(null);
    const started = performance.now();
    try {
      const payload = await api<{ result: unknown }>('/api/v1/playground/call', {
        method: 'POST',
        json: { alias: selected.alias, args, clientKeyId },
      });
      setDurationMs(Math.round(performance.now() - started));
      setResult(payload.result);
    } catch (err) {
      setDurationMs(Math.round(performance.now() - started));
      setError(err instanceof ApiError ? err.message : 'Playground call failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Playground"
        description="Invoke tools through the real policy/router path. Never auto-runs on load."
      />

      {tools.length === 0 ? (
        <EmptyState title="No tools available" body="Discover servers first." />
      ) : (
        <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4 xl:grid-cols-2">
          <Panel className="space-y-3">
            <Field label="Tool">
              <select
                className={inputClass}
                value={alias}
                onChange={(event) => setAlias(event.target.value)}
              >
                {tools.map((tool) => (
                  <option key={tool.id} value={tool.alias}>
                    {tool.alias}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Policy identity (client key)">
              <select
                className={inputClass}
                value={clientKeyId}
                onChange={(event) => setClientKeyId(event.target.value)}
                required
              >
                {keys.map((key) => (
                  <option key={key.id} value={key.id}>
                    {key.label} ({key.keyPrefix}…)
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={mode === 'form' ? 'primary' : 'secondary'}
                onClick={() => setMode('form')}
              >
                Form
              </Button>
              <Button
                type="button"
                variant={mode === 'raw' ? 'primary' : 'secondary'}
                onClick={() => setMode('raw')}
              >
                Raw JSON
              </Button>
            </div>
            {mode === 'form' ? (
              fields.length === 0 ? (
                <p className="text-sm text-harbor-deep/60">No simple fields — use raw JSON.</p>
              ) : (
                fields.map((field) => (
                  <Field key={field.name} label={`${field.name}${field.required ? ' *' : ''}`}>
                    <input
                      className={inputClass}
                      value={values[field.name] ?? ''}
                      onChange={(event) =>
                        setValues({ ...values, [field.name]: event.target.value })
                      }
                    />
                  </Field>
                ))
              )
            ) : (
              <Field label="Arguments JSON">
                <textarea
                  className={`${inputClass} min-h-40 font-mono`}
                  value={rawJson}
                  onChange={(event) => setRawJson(event.target.value)}
                />
              </Field>
            )}
            <Button type="submit" disabled={busy || !clientKeyId}>
              {busy ? 'Calling…' : 'Call tool'}
            </Button>
          </Panel>

          <Panel>
            <h2 className="font-display text-xl">Result</h2>
            <p className="mt-1 text-sm text-harbor-deep/60">
              Duration {formatDuration(durationMs)} · see Traffic for persisted event
            </p>
            {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
            {result ? (
              <pre className="mt-4 max-h-[28rem] overflow-auto rounded-2xl bg-harbor-navy p-4 text-xs text-harbor-mist">
                {JSON.stringify(result, null, 2)}
              </pre>
            ) : (
              <div className="mt-4">
                <EmptyState title="No result yet" body="Submit a confirmed call to see output." />
              </div>
            )}
          </Panel>
        </form>
      )}
    </div>
  );
}

export default function PlaygroundPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading playground…" />}>
      <PlaygroundInner />
    </Suspense>
  );
}
