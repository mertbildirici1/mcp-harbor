import Link from 'next/link';

const nav = ['Overview', 'Servers', 'Tools', 'Traffic', 'Policies', 'Playground', 'Settings'];

export default function DashboardPlaceholderPage() {
  return (
    <div className="min-h-screen bg-harbor-foam text-harbor-navy">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8 md:px-10">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-2xl">Harbor Dashboard</p>
            <p className="text-sm text-harbor-deep/70">
              Management UI arrives in Milestone 5. Foundation health is available now.
            </p>
          </div>
          <Link href="/" className="text-sm font-medium text-harbor-teal hover:underline">
            ← Landing
          </Link>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[220px_1fr]">
          <aside className="rounded-3xl border border-harbor-navy/10 bg-white/70 p-4">
            <ul className="space-y-1">
              {nav.map((item) => (
                <li
                  key={item}
                  className="rounded-2xl px-3 py-2 text-sm text-harbor-deep/70 data-[active=true]:bg-harbor-navy data-[active=true]:text-harbor-foam"
                  data-active={item === 'Overview'}
                >
                  {item}
                </li>
              ))}
            </ul>
          </aside>

          <section className="rounded-3xl border border-harbor-navy/10 bg-white/70 p-6 md:p-8">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-harbor-teal">
              Environment · local
            </p>
            <h1 className="mt-3 font-display text-3xl">Foundation ready</h1>
            <p className="mt-3 max-w-2xl text-harbor-deep/75">
              Gateway health endpoints, PostgreSQL migrations, and labeled fixture servers are part
              of Milestone 1. Protocol routing and operator auth land in later milestones.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {['Calls', 'Success', 'P95', 'Servers'].map((label) => (
                <div
                  key={label}
                  className="rounded-2xl border border-dashed border-harbor-navy/15 bg-harbor-sand/50 p-4"
                >
                  <p className="text-xs uppercase tracking-[0.16em] text-harbor-deep/50">{label}</p>
                  <p className="mt-2 font-display text-3xl text-harbor-navy/40">—</p>
                  <p className="mt-1 text-xs text-harbor-deep/50">No fabricated metrics</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
