'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import { ensureOperatorSession } from '../../lib/auth';
import { Button, Field, inputClass } from '../../components/ui';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkingLocal, setCheckingLocal] = useState(true);

  const nextPath = () => {
    const next = params.get('next') || '/dashboard';
    return next.startsWith('/') ? next : '/dashboard';
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await ensureOperatorSession();
        if (!cancelled) {
          const next = params.get('next') || '/dashboard';
          router.replace(next.startsWith('/') ? next : '/dashboard');
        }
      } catch {
        if (!cancelled) setCheckingLocal(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/v1/auth/login', {
        method: 'POST',
        json: { username, password },
      });
      router.replace(nextPath());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  if (checkingLocal) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-harbor-foam text-harbor-deep/60">
        Opening local dashboard…
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-harbor-foam px-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(31,138,122,0.16),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(11,31,51,0.12),transparent_35%)]" />
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="relative w-full max-w-md rounded-[2rem] border border-harbor-navy/10 bg-white/85 p-8 shadow-harbor backdrop-blur-sm"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-harbor-teal">
          Operator
        </p>
        <h1 className="mt-2 font-display text-3xl text-harbor-navy">Sign in to Harbor</h1>
        <p className="mt-2 text-sm text-harbor-deep/65">
          Password login is for non-loopback or locked-down installs. On a default local bind, the
          dashboard opens without a password.
        </p>
        <div className="mt-6 space-y-4">
          <Field label="Username">
            <input
              className={inputClass}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />
          </Field>
          <Field label="Password">
            <input
              className={inputClass}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
        </div>
        {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
        <div className="mt-6 flex items-center justify-between gap-3">
          <Link href="/" className="text-sm text-harbor-deep/60 hover:text-harbor-teal">
            ← Landing
          </Link>
          <Button disabled={busy} type="submit">
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </div>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-harbor-foam text-harbor-deep/60">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
