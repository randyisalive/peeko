import type { QueryClient } from '@tanstack/react-query';

export const queryKeys = {
  authMe: ['auth', 'me'] as const,
  settings: ['settings'] as const,
  routerHealth: ['routerHealth'] as const,
  dashboard: (month: string) => ['dashboard', month] as const,
  monthlyPlan: (month: string) => ['monthlyPlan', month] as const,
  transactions: (params: Record<string, string>) => ['transactions', params] as const,
  categories: ['categories'] as const,
  accounts: ['accounts'] as const,
  statementReview: (profileId: number, month: string, accountId?: number) =>
    ['statementReview', profileId, month, accountId] as const,
  recurring: ['recurring'] as const,
  csvPresets: ['csvPresets'] as const,
  loans: ['loans'] as const,
  goals: ['goals'] as const,
  holdings: ['holdings'] as const,
  fxRates: ['fxRates'] as const,
  analytics: (horizon: number, month: string, currency: string) =>
    ['analytics', horizon, month, currency] as const,
  aiPayloadPreview: (month: string, currency: string) => ['aiPayloadPreview', month, currency] as const,
  aiReports: ['aiReports'] as const,
  aiUsage: ['aiUsage'] as const,
  syncTargets: ['syncTargets'] as const,
  rules: ['rules'] as const,
  snapshots: ['snapshots'] as const,
  profiles: ['profiles'] as const,
  attachments: (scope: { profileId?: number; transactionId?: number; loanId?: number }) =>
    ['attachments', scope] as const,
  budgetOverrides: (profileId: number, month: string) =>
    ['budgetOverrides', profileId, month] as const,
  annualReview: (profileId: number, start: string, end: string, compareStart: string, compareEnd: string) =>
    ['annualReview', profileId, start, end, compareStart, compareEnd] as const,
  alerts: (profileId: number, month: string) => ['alerts', profileId, month] as const,
  alertRules: (profileId: number) => ['alertRules', profileId] as const,
  webhooks: ['webhooks'] as const,
  trash: (profileId: number) => ['trash', profileId] as const,
  dataHealth: (profileId: number) => ['dataHealth', profileId] as const,
  bugReports: ['bugReports'] as const,
  adminBugReports: (status: string) => ['adminBugReports', status] as const,
  featureRequests: ['featureRequests'] as const,
  adminFeatureRequests: (status: string, area: string) =>
    ['adminFeatureRequests', status, area] as const,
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
      return root !== 'routerHealth' && root !== 'auth';
    },
  });
}
