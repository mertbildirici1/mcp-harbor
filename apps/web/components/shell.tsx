'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useDashboard } from './dashboard-provider';
import { Badge, Button } from './ui';
import type { TimeRange } from '../lib/api';

const nav = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/servers', label: 'Servers' },
  { href: '/dashboard/tools', label: 'Tools' },
  { href: '/dashboard/traffic', label: 'Traffic' },
  { href: '/dashboard/policies', label: 'Policies' },
  { href: '/dashboard/playground', label: 'Playground' },
  { href: '/dashboard/settings', label: 'Settings' },
];

const ranges: TimeRange[] = ['15m', '1h', '24h', '7d'];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { operator, loading, localMode, range, setRange, telemetry, logout, live, setLive } =
    useDashboard();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-harbor-foam text-harbor-deep/70">
        Checking operator session…
      </div>
    );
  }

  if (!operator) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_12%_0%,rgba(31,138,122,0.12),transparent_36%),linear-gradient(180deg,#f3f7f6_0%,#e8efec_100%)] text-harbor-navy">
      <div className="mx-auto flex min-h-screen max-w-7xl gap-6 px-4 py-6 md:px-8">
        <aside className="hidden w-56 shrink-0 flex-col rounded-[1.75rem] border border-harbor-navy/10 bg-white/75 p-4 backdrop-blur-sm lg:flex">
          <div className="mb-6 px-2">
            <p className="font-display text-2xl tracking-tight">MCP Harbor</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-harbor-deep/50">
              Local · operator
            </p>
          </div>
          <nav className="space-y-1">
            {nav.map((item) => {
              const active =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-2xl px-3 py-2 text-sm transition ${
                    active
                      ? 'bg-harbor-navy text-harbor-foam'
                      : 'text-harbor-deep/70 hover:bg-harbor-sand/80 hover:text-harbor-navy'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto space-y-3 px-2 pt-8">
            <p className="text-xs text-harbor-deep/55">
              {localMode ? 'Local open UI' : 'Signed in'} · {operator.username}
            </p>
            {!localMode ? (
              <Button variant="ghost" className="px-0" onClick={() => void logout()}>
                Sign out
              </Button>
            ) : (
              <Link href="/" className="text-xs text-harbor-deep/55 hover:text-harbor-teal">
                ← Landing
              </Link>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <header className="flex flex-col gap-3 rounded-[1.75rem] border border-harbor-navy/10 bg-white/75 px-4 py-3 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-harbor-teal/30 bg-harbor-teal/10 text-harbor-teal">
                environment · local
              </Badge>
              <Badge
                className={
                  telemetry?.degraded
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }
              >
                {telemetry?.degraded ? 'telemetry degraded' : 'telemetry ok'}
              </Badge>
              <label className="ml-1 inline-flex items-center gap-2 text-xs text-harbor-deep/65">
                <input
                  type="checkbox"
                  checked={live}
                  onChange={(event) => setLive(event.target.checked)}
                />
                Live
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {ranges.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRange(item)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    range === item
                      ? 'bg-harbor-navy text-harbor-foam'
                      : 'text-harbor-deep/60 hover:bg-harbor-sand'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </header>

          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap rounded-full border border-harbor-navy/10 bg-white/80 px-3 py-1.5 text-xs font-medium"
              >
                {item.label}
              </Link>
            ))}
          </div>

          {telemetry?.degraded ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Telemetry is degraded — {telemetry.droppedEvents} dropped event
              {telemetry.droppedEvents === 1 ? '' : 's'}. Last flush{' '}
              {telemetry.lastFlushOk ? 'succeeded' : 'failed'}
              {telemetry.lastFlushAt
                ? ` at ${new Date(telemetry.lastFlushAt).toLocaleString()}`
                : ''}
              .
            </div>
          ) : null}

          <main className="min-w-0 flex-1 pb-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
