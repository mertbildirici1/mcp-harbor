'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../../../components/dashboard-provider';
import {
  Badge,
  EmptyState,
  ErrorState,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
} from '../../../components/ui';
import { api, ApiError } from '../../../lib/api';
import type { ToolAggregate, ToolRow } from '../../../lib/types';

export default function ToolsPage() {
  const { range, tick } = useDashboard();
  const [tools, setTools] = useState<ToolRow[]>([]);
  const [stats, setStats] = useState<Record<string, ToolAggregate>>({});
  const [stale, setStale] = useState(false);
  const [selected, setSelected] = useState<ToolRow | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [toolRes, metricRes] = await Promise.all([
          api<{ tools: ToolRow[]; stale: boolean }>('/api/v1/tools'),
          api<{ tools: ToolAggregate[] }>(`/api/v1/metrics/tools?range=${range}`),
        ]);
        if (cancelled) return;
        setTools(toolRes.tools);
        setStale(toolRes.stale);
        setStats(Object.fromEntries(metricRes.tools.map((row) => [row.alias, row])));
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Failed to load tools');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [range, tick]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return tools.filter((tool) =>
      `${tool.alias} ${tool.originalName} ${tool.description ?? ''} ${tool.serverSlug}`
        .toLowerCase()
        .includes(q),
    );
  }, [tools, query]);

  if (loading) return <LoadingState label="Loading tools…" />;
  if (error && tools.length === 0) return <ErrorState message={error} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tools"
        description="Stable aliases from discovery. Descriptions are untrusted text."
      />

      {stale ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Registry marked stale — refresh discovery from Servers.
        </div>
      ) : null}

      <input
        className={`${inputClass} max-w-md`}
        placeholder="Search alias, name, server…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {filtered.length === 0 ? (
        <EmptyState title="No tools" body="Discover servers to populate the registry." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <Panel className="overflow-x-auto p-0">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-harbor-navy/10 text-xs uppercase tracking-[0.14em] text-harbor-deep/50">
                <tr>
                  <th className="px-4 py-3">Alias</th>
                  <th className="px-4 py-3">Server</th>
                  <th className="px-4 py-3">Calls</th>
                  <th className="px-4 py-3">Enabled</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tool) => (
                  <tr
                    key={tool.id}
                    className="cursor-pointer border-b border-harbor-navy/5 last:border-0 hover:bg-harbor-sand/40"
                    onClick={() => setSelected(tool)}
                  >
                    <td className="px-4 py-3 font-mono text-xs">{tool.alias}</td>
                    <td className="px-4 py-3">{tool.serverSlug}</td>
                    <td className="px-4 py-3">{stats[tool.alias]?.calls ?? 0}</td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          tool.enabled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }
                      >
                        {tool.enabled ? 'on' : 'off'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel>
            {selected ? (
              <div className="space-y-3">
                <h2 className="font-display text-xl">{selected.alias}</h2>
                <p className="text-sm text-harbor-deep/70">
                  {selected.description || 'No description provided by upstream.'}
                </p>
                <p className="font-mono text-xs text-harbor-deep/55">
                  {selected.serverSlug}/{selected.originalName}
                </p>
                <pre className="max-h-72 overflow-auto rounded-2xl bg-harbor-navy p-4 text-xs text-harbor-mist">
                  {JSON.stringify(selected.inputSchema, null, 2)}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/dashboard/playground?alias=${encodeURIComponent(selected.alias)}`}
                    className="rounded-full bg-harbor-navy px-4 py-2 text-sm font-semibold text-harbor-foam"
                  >
                    Open playground
                  </Link>
                  <Link
                    href={`/dashboard/traffic?alias=${encodeURIComponent(selected.alias)}`}
                    className="rounded-full border border-harbor-navy/15 px-4 py-2 text-sm font-semibold"
                  >
                    View traffic
                  </Link>
                </div>
              </div>
            ) : (
              <EmptyState title="Select a tool" body="Schema and links appear here." />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
