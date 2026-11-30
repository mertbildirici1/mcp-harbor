'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useDashboard } from '../../../components/dashboard-provider';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
} from '../../../components/ui';
import { api, ApiError, formatDuration, formatWhen, outcomeTone } from '../../../lib/api';
import type { TelemetryStatus, TrafficItem } from '../../../lib/types';

function TrafficInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { range, tick, live, setLive, setTelemetry } = useDashboard();
  const [items, setItems] = useState<TrafficItem[]>([]);
  const [selected, setSelected] = useState<TrafficItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);

  const filters = useMemo(
    () => ({
      outcome: params.get('outcome') ?? '',
      alias: params.get('alias') ?? '',
      traceId: params.get('traceId') ?? '',
      source: params.get('source') ?? '',
    }),
    [params],
  );

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/dashboard/traffic?${next.toString()}`);
  }

  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    async function load() {
      try {
        const query = new URLSearchParams({ range, limit: '50' });
        if (filters.outcome) query.set('outcome', filters.outcome);
        if (filters.alias) query.set('alias', filters.alias);
        if (filters.traceId) query.set('traceId', filters.traceId);
        const payload = await api<{ items: TrafficItem[]; telemetry: TelemetryStatus }>(
          `/api/v1/traffic?${query.toString()}`,
        );
        if (cancelled) return;
        let rows = payload.items;
        if (filters.source) rows = rows.filter((row) => row.source === filters.source);
        setItems(rows);
        setTelemetry(payload.telemetry);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Failed to load traffic');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [range, tick, filters, paused, setTelemetry]);

  useEffect(() => {
    if (selected) setPaused(true);
  }, [selected]);

  if (loading) return <LoadingState label="Loading traffic…" />;
  if (error && items.length === 0) return <ErrorState message={error} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Traffic"
        description="Cursor-paginated terminal events. Live updates pause while inspecting a call."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              setPaused(false);
              setSelected(null);
              if (!live) setLive(true);
            }}
          >
            Resume live
          </Button>
        }
      />

      <div className="grid gap-2 md:grid-cols-4">
        <input
          className={inputClass}
          placeholder="Alias"
          value={filters.alias}
          onChange={(event) => updateFilter('alias', event.target.value)}
        />
        <input
          className={inputClass}
          placeholder="Outcome"
          value={filters.outcome}
          onChange={(event) => updateFilter('outcome', event.target.value)}
        />
        <input
          className={inputClass}
          placeholder="Trace ID"
          value={filters.traceId}
          onChange={(event) => updateFilter('traceId', event.target.value)}
        />
        <select
          className={inputClass}
          value={filters.source}
          onChange={(event) => updateFilter('source', event.target.value)}
        >
          <option value="">All sources</option>
          <option value="mcp">mcp</option>
          <option value="playground">playground</option>
        </select>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No traffic"
          body="Call tools through MCP or Playground to populate this view."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
          <Panel className="overflow-x-auto p-0">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-harbor-navy/10 text-xs uppercase tracking-[0.14em] text-harbor-deep/50">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Alias</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Source</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="cursor-pointer border-b border-harbor-navy/5 last:border-0 hover:bg-harbor-sand/40"
                    onClick={() => setSelected(item)}
                  >
                    <td className="px-4 py-3 text-xs text-harbor-deep/65">
                      {formatWhen(item.startedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{item.alias}</td>
                    <td className="px-4 py-3">
                      <Badge className={outcomeTone(item.outcome)}>{item.outcome}</Badge>
                    </td>
                    <td className="px-4 py-3">{formatDuration(item.durationMs)}</td>
                    <td className="px-4 py-3 text-xs">{item.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel>
            {selected ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-xl">Call detail</h2>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSelected(null);
                      setPaused(false);
                    }}
                  >
                    Close
                  </Button>
                </div>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.14em] text-harbor-deep/45">
                      Trace
                    </dt>
                    <dd className="font-mono text-xs">{selected.traceId}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.14em] text-harbor-deep/45">
                      Alias
                    </dt>
                    <dd>{selected.alias}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.14em] text-harbor-deep/45">
                      Duration
                    </dt>
                    <dd>
                      {formatDuration(selected.durationMs)} · upstream{' '}
                      {formatDuration(selected.upstreamMs)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.14em] text-harbor-deep/45">
                      Error
                    </dt>
                    <dd>{selected.sanitizedError ?? '—'}</dd>
                  </div>
                </dl>
                <pre className="max-h-80 overflow-auto rounded-2xl bg-harbor-navy p-4 text-xs text-harbor-mist">
                  {JSON.stringify(selected, null, 2)}
                </pre>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void navigator.clipboard.writeText(JSON.stringify(selected, null, 2))
                  }
                >
                  Copy JSON
                </Button>
              </div>
            ) : (
              <EmptyState title="Select a call" body="Details open in this drawer." />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

export default function TrafficPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading traffic…" />}>
      <TrafficInner />
    </Suspense>
  );
}
