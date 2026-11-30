'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LatencyChart, VolumeChart } from '../../components/charts';
import { useDashboard } from '../../components/dashboard-provider';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  StatCard,
} from '../../components/ui';
import { api, ApiError, formatDuration, formatRate, formatWhen, outcomeTone } from '../../lib/api';
import type {
  MetricsOverview,
  TimeseriesBucket,
  ToolAggregate,
  TrafficItem,
} from '../../lib/types';

export default function OverviewPage() {
  const router = useRouter();
  const { range, tick, setTelemetry } = useDashboard();
  const [overview, setOverview] = useState<MetricsOverview | null>(null);
  const [buckets, setBuckets] = useState<TimeseriesBucket[]>([]);
  const [tools, setTools] = useState<ToolAggregate[]>([]);
  const [failures, setFailures] = useState<TrafficItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [metrics, series, toolStats, traffic] = await Promise.all([
          api<MetricsOverview>(`/api/v1/metrics/overview?range=${range}`),
          api<{ buckets: TimeseriesBucket[] }>(`/api/v1/metrics/timeseries?range=${range}`),
          api<{ tools: ToolAggregate[] }>(`/api/v1/metrics/tools?range=${range}`),
          api<{ items: TrafficItem[] }>(`/api/v1/traffic?range=${range}&limit=8`),
        ]);
        if (cancelled) return;
        setOverview(metrics);
        setBuckets(series.buckets);
        setTools(toolStats.tools.slice(0, 6));
        setFailures(
          traffic.items.filter((item) => item.outcome !== 'success' && item.outcome !== 'denied'),
        );
        setTelemetry(metrics.telemetry);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load overview');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [range, tick, setTelemetry]);

  if (loading && !overview) return <LoadingState label="Loading overview…" />;
  if (error && !overview) return <ErrorState message={error} onRetry={() => setLoading(true)} />;
  if (!overview) {
    return (
      <EmptyState
        title="No metrics yet"
        body="Make fixture tool calls through Harbor, then refresh. Metrics are never fabricated."
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        description="Live aggregates from real tool calls. Empty values stay as em dashes."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total calls"
          value={String(overview.totalCalls)}
          hint={`Range ${overview.range}`}
          onClick={() => router.push('/dashboard/traffic')}
        />
        <StatCard
          label="Success rate"
          value={formatRate(overview.successRate)}
          hint={`${overview.success} success · ${overview.denied} denied`}
          onClick={() => router.push('/dashboard/traffic?outcome=success')}
        />
        <StatCard
          label="P95 latency"
          value={formatDuration(overview.p95)}
          hint={`n=${overview.latencySampleSize}`}
        />
        <StatCard
          label="Healthy servers"
          value={`${overview.healthyServers}/${overview.serversChecked}`}
          onClick={() => router.push('/dashboard/servers')}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl">Request volume</h2>
            <Link href="/dashboard/traffic" className="text-xs text-harbor-teal hover:underline">
              Open traffic
            </Link>
          </div>
          <VolumeChart buckets={buckets} />
        </Panel>
        <Panel>
          <h2 className="mb-3 font-display text-xl">P95 latency</h2>
          <LatencyChart buckets={buckets} />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <h2 className="mb-3 font-display text-xl">Busiest tools</h2>
          {tools.length === 0 ? (
            <EmptyState title="No tool traffic" body="Invoke tools via MCP or the playground." />
          ) : (
            <ul className="divide-y divide-harbor-navy/5">
              {tools.map((tool) => (
                <li key={tool.alias} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-mono text-sm">{tool.alias}</p>
                    <p className="text-xs text-harbor-deep/55">
                      {tool.success} ok · {tool.errors} errors · p95 {formatDuration(tool.p95)}
                    </p>
                  </div>
                  <Badge className="border-harbor-navy/10 bg-harbor-sand/60 text-harbor-deep">
                    {tool.calls}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel>
          <h2 className="mb-3 font-display text-xl">Recent failures</h2>
          {failures.length === 0 ? (
            <EmptyState title="No failures" body="Upstream errors and timeouts appear here." />
          ) : (
            <ul className="space-y-2">
              {failures.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/dashboard/traffic?traceId=${item.traceId}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-harbor-navy/5 px-3 py-2 hover:border-harbor-teal/30"
                  >
                    <div>
                      <p className="font-mono text-sm">{item.alias}</p>
                      <p className="text-xs text-harbor-deep/55">{formatWhen(item.startedAt)}</p>
                    </div>
                    <Badge className={outcomeTone(item.outcome)}>{item.outcome}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
