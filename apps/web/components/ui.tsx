import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="font-display text-3xl tracking-tight text-harbor-navy">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-harbor-deep/70">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-3xl border border-harbor-navy/10 bg-white/80 p-5 shadow-sm backdrop-blur-sm ${className}`}
    >
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-harbor-deep/50">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl text-harbor-navy">{value}</p>
      {hint ? <p className="mt-1 text-xs text-harbor-deep/55">{hint}</p> : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-3xl border border-harbor-navy/10 bg-white/80 p-4 text-left transition hover:border-harbor-teal/40 hover:shadow-sm"
      >
        {body}
      </button>
    );
  }
  return <div className="rounded-3xl border border-harbor-navy/10 bg-white/80 p-4">{body}</div>;
}

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-harbor-navy/15 bg-harbor-sand/40 px-4 py-10 text-center">
      <p className="font-display text-xl text-harbor-navy">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-harbor-deep/65">{body}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-rose-900">
      <p className="font-medium">Something went wrong</p>
      <p className="mt-1 text-sm opacity-80">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full border border-rose-300 bg-white px-3 py-1.5 text-sm"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="rounded-2xl border border-harbor-navy/10 bg-white/60 px-4 py-10 text-center text-sm text-harbor-deep/60">
      {label}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}) {
  const styles = {
    primary: 'bg-harbor-navy text-harbor-foam hover:bg-harbor-deep',
    secondary: 'border border-harbor-navy/15 bg-white text-harbor-navy hover:border-harbor-teal/40',
    danger: 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100',
    ghost: 'text-harbor-deep/70 hover:text-harbor-teal',
  }[variant];
  return (
    <button
      type="button"
      className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-harbor-deep">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-harbor-deep/55">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-2xl border border-harbor-navy/15 bg-white px-3 py-2 text-sm text-harbor-navy outline-none focus:border-harbor-teal/50';
