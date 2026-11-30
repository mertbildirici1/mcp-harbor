import type { TimeseriesBucket } from '../lib/types';

export function VolumeChart({ buckets }: { buckets: TimeseriesBucket[] }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.calls));
  const width = 640;
  const height = 160;
  const pad = 12;

  if (buckets.length === 0) {
    return <p className="text-sm text-harbor-deep/55">No traffic in this range.</p>;
  }

  const step = buckets.length > 1 ? (width - pad * 2) / (buckets.length - 1) : 0;
  const successPath = buckets
    .map((bucket, index) => {
      const x = pad + index * step;
      const y = height - pad - (bucket.success / max) * (height - pad * 2);
      return `${index === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-40 w-full"
      role="img"
      aria-label="Call volume"
    >
      {buckets.map((bucket, index) => {
        const x = pad + index * step - 4;
        const h = (bucket.calls / max) * (height - pad * 2);
        return (
          <rect
            key={bucket.bucketStart}
            x={x}
            y={height - pad - h}
            width={8}
            height={h}
            rx={3}
            className="fill-harbor-teal/25"
          />
        );
      })}
      <path d={successPath} className="fill-none stroke-harbor-teal stroke-2" />
    </svg>
  );
}

export function LatencyChart({ buckets }: { buckets: TimeseriesBucket[] }) {
  const values = buckets
    .map((bucket) => bucket.p95)
    .filter((value): value is number => value != null);
  const max = Math.max(1, ...values);
  const width = 640;
  const height = 120;
  const pad = 12;

  if (values.length === 0) {
    return <p className="text-sm text-harbor-deep/55">No latency samples yet.</p>;
  }

  const step = buckets.length > 1 ? (width - pad * 2) / (buckets.length - 1) : 0;
  const points = buckets
    .map((bucket, index) => {
      if (bucket.p95 == null) return null;
      const x = pad + index * step;
      const y = height - pad - (bucket.p95 / max) * (height - pad * 2);
      return `${x},${y}`;
    })
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-28 w-full"
      role="img"
      aria-label="P95 latency"
    >
      <polyline points={points} className="fill-none stroke-harbor-navy stroke-2" />
    </svg>
  );
}
