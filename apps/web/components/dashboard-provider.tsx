'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, ApiError, type TimeRange } from '../lib/api';
import type { Operator, TelemetryStatus } from '../lib/types';

interface DashboardContextValue {
  operator: Operator | null;
  loading: boolean;
  range: TimeRange;
  setRange: (range: TimeRange) => void;
  telemetry: TelemetryStatus | null;
  setTelemetry: (status: TelemetryStatus | null) => void;
  refreshOperator: () => Promise<void>;
  logout: () => Promise<void>;
  live: boolean;
  setLive: (live: boolean) => void;
  tick: number;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [operator, setOperator] = useState<Operator | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<TimeRange>('1h');
  const [telemetry, setTelemetry] = useState<TelemetryStatus | null>(null);
  const [live, setLive] = useState(true);
  const [tick, setTick] = useState(0);

  const refreshOperator = useCallback(async () => {
    try {
      const me = await api<Operator>('/api/v1/auth/me');
      setOperator(me);
    } catch (error) {
      setOperator(null);
      if (error instanceof ApiError && error.status === 401 && pathname !== '/login') {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      }
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    void refreshOperator();
  }, [refreshOperator]);

  useEffect(() => {
    if (!operator || !live) return;
    const source = new EventSource('/api/v1/events', { withCredentials: true });
    const bump = () => setTick((value) => value + 1);
    source.addEventListener('traffic', bump);
    source.addEventListener('telemetry', bump);
    source.onerror = () => {
      source.close();
    };
    return () => source.close();
  }, [operator, live]);

  useEffect(() => {
    if (!operator || !live) return;
    const timer = setInterval(() => setTick((value) => value + 1), 15_000);
    return () => clearInterval(timer);
  }, [operator, live]);

  const logout = useCallback(async () => {
    await api('/api/v1/auth/logout', { method: 'POST', json: {} });
    setOperator(null);
    router.replace('/login');
  }, [router]);

  const value = useMemo(
    () => ({
      operator,
      loading,
      range,
      setRange,
      telemetry,
      setTelemetry,
      refreshOperator,
      logout,
      live,
      setLive,
      tick,
    }),
    [operator, loading, range, telemetry, refreshOperator, logout, live, tick],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard requires DashboardProvider');
  return ctx;
}
