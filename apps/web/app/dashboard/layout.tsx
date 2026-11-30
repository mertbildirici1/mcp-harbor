import type { ReactNode } from 'react';
import { DashboardProvider } from '../../components/dashboard-provider';
import { DashboardShell } from '../../components/shell';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardProvider>
      <DashboardShell>{children}</DashboardShell>
    </DashboardProvider>
  );
}
