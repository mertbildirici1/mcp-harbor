import Link from 'next/link';

const pillars = [
  {
    title: 'Aggregate',
    body: 'Register HTTP and trusted stdio MCP servers behind one authenticated endpoint.',
  },
  {
    title: 'Enforce',
    body: 'Default-deny policies, scoped client keys, and tool allowlists at call time.',
  },
  {
    title: 'Observe',
    body: 'Traffic, latency, and health from real calls — never fabricated metrics.',
  },
];

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-harbor-foam text-harbor-navy">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,rgba(31,138,122,0.18),transparent_42%),radial-gradient(circle_at_82%_12%,rgba(18,48,74,0.16),transparent_36%),linear-gradient(180deg,#f3f7f6_0%,#e7efec_48%,#d9e6e1_100%)]" />
        <div className="harbor-grid absolute inset-0 opacity-70" />
        <div className="wave-band absolute bottom-[28%] left-[-10%] h-24 w-[120%] origin-center animate-swell blur-2xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-6 pb-16 pt-8 md:px-10">
        <header className="flex items-center justify-between gap-4 animate-fadeUp">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-harbor-teal/30 bg-white/70 shadow-sm">
              <span className="font-display text-lg text-harbor-teal">H</span>
            </div>
            <div>
              <p className="font-display text-xl tracking-tight text-harbor-navy">MCP Harbor</p>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-harbor-deep/60">
                Self-hosted gateway
              </p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-harbor-deep/80 sm:flex">
            <a href="#overview" className="hover:text-harbor-teal">
              Overview
            </a>
            <a href="#local" className="hover:text-harbor-teal">
              Local demo
            </a>
            <Link
              href="/dashboard"
              className="rounded-full border border-harbor-navy/15 bg-white/70 px-4 py-2 font-medium text-harbor-navy transition hover:border-harbor-teal/40 hover:text-harbor-teal"
            >
              Open dashboard
            </Link>
          </nav>
        </header>

        <section className="mt-16 grid flex-1 items-center gap-12 lg:mt-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="animate-fadeUp" style={{ animationDelay: '80ms' }}>
            <p className="font-display text-5xl leading-[0.95] tracking-tight text-harbor-navy md:text-7xl">
              MCP Harbor
            </p>
            <h1 className="mt-5 max-w-xl font-display text-2xl leading-snug text-harbor-deep md:text-3xl">
              One gateway. Complete visibility.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-harbor-deep/75">
              Sit between AI clients and upstream MCP servers. Aggregate tools, route calls, enforce
              policy, and inspect traffic — all on your machine, with no mandatory cloud services.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="rounded-full bg-harbor-navy px-5 py-3 text-sm font-semibold text-harbor-foam transition hover:bg-harbor-deep"
              >
                Launch dashboard
              </Link>
              <a
                href="#local"
                className="rounded-full border border-harbor-navy/20 bg-white/60 px-5 py-3 text-sm font-semibold text-harbor-navy transition hover:border-harbor-teal/50"
              >
                Run offline demo
              </a>
            </div>
          </div>

          <div
            className="relative animate-drift rounded-[2rem] border border-white/60 bg-harbor-navy p-6 text-harbor-foam shadow-harbor md:p-8"
            style={{ animationDelay: '160ms' }}
          >
            <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-harbor-teal/30 blur-2xl" />
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-harbor-mist/70">
              Live local path
            </p>
            <p className="mt-4 font-display text-3xl leading-none">Client → Harbor → Fixtures</p>
            <div className="mt-8 space-y-3 font-mono text-sm">
              <div className="rounded-2xl bg-white/5 px-4 py-3">
                <span className="text-harbor-teal">POST</span> /mcp
              </div>
              <div className="rounded-2xl bg-white/5 px-4 py-3">tools/list · tools/call</div>
              <div className="rounded-2xl bg-white/5 px-4 py-3">policy · telemetry · health</div>
            </div>
            <p className="mt-8 text-sm leading-relaxed text-harbor-mist/80">
              Operator dashboard, policy enforcement, and live traffic from real fixture calls — all
              on loopback.
            </p>
          </div>
        </section>

        <section id="overview" className="mt-20 grid gap-6 md:grid-cols-3">
          {pillars.map((pillar, index) => (
            <article
              key={pillar.title}
              className="rounded-3xl border border-harbor-navy/10 bg-white/55 p-6 backdrop-blur-sm animate-fadeUp"
              style={{ animationDelay: `${220 + index * 80}ms` }}
            >
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-harbor-teal">
                0{index + 1}
              </p>
              <h2 className="mt-3 font-display text-2xl text-harbor-navy">{pillar.title}</h2>
              <p className="mt-3 text-harbor-deep/75">{pillar.body}</p>
            </article>
          ))}
        </section>

        <section
          id="local"
          className="mt-16 rounded-[2rem] border border-harbor-navy/10 bg-white/70 p-8 backdrop-blur-sm md:p-10"
        >
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-harbor-teal">
            Offline first
          </p>
          <h2 className="mt-3 font-display text-3xl text-harbor-navy">
            Start in under five minutes
          </h2>
          <p className="mt-3 max-w-2xl text-harbor-deep/75">
            No API keys, hosted databases, or LLM dependencies. After images and packages are
            installed, Harbor runs fully locally with deterministic fixtures.
          </p>
          <pre className="mt-6 overflow-x-auto rounded-2xl bg-harbor-navy p-5 font-mono text-sm leading-relaxed text-harbor-mist">
            {`make init
make up
make demo
# Dashboard: http://127.0.0.1:3000
# Gateway:   http://127.0.0.1:8080`}
          </pre>
        </section>

        <footer className="mt-16 flex flex-col gap-2 border-t border-harbor-navy/10 pt-6 text-sm text-harbor-deep/60 sm:flex-row sm:items-center sm:justify-between">
          <p>Apache-2.0 · Self-hosted · Single-operator MVP</p>
          <p className="font-mono text-xs uppercase tracking-[0.18em]">Milestone 5 · Dashboard</p>
        </footer>
      </div>
    </main>
  );
}
