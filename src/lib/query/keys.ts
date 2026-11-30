import type { QueryClient } from '@tanstack/react-query';

export const queryKeys = {
  settings: ['settings'] as const,
  routerHealth: ['routerHealth'] as const,
  dashboard: (month: string) => ['dashboard', month] as const,
  transactions: (params: Record<string, string>) => ['transactions', params] as const,
  categories: ['categories'] as const,
  accounts: ['accounts'] as const,
  recurring: ['recurring'] as const,
  csvPresets: ['csvPresets'] as const,
  loans: ['loans'] as const,
  goals: ['goals'] as const,
  holdings: ['holdings'] as const,
  fxRates: ['fxRates'] as const,
  analytics: (horizon: number, year: string, month: string) =>
    ['analytics', horizon, year, month] as const,
  aiPayloadPreview: (month: string) => ['aiPayloadPreview', month] as const,
  aiReports: ['aiReports'] as const,
  aiUsage: ['aiUsage'] as const,
  authStatus: ['authStatus'] as const,
  syncTargets: ['syncTargets'] as const,
};

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function invalidateAllFinanceQueries(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({
    predicate: (q) => {
      const root = q.queryKey[0];
      return root !== 'routerHealth';
    },
  });
}
