'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '@/lib/finance/currency';
import { fetchJson, invalidateAllFinanceQueries, queryKeys } from '@/lib/query/keys';
import { flushOfflineQueue, getOfflineQueueCount } from '@/lib/offline/queue';

export interface AppSettings {
  id: number;
  currency: string;
  theme: 'light' | 'dark' | 'system';
  emergencyFundTargetMonths: number;
  needsTargetPct: number;
  wantsTargetPct: number;
  savingsTargetPct: number;
  nineRouterBaseUrl: string;
  nineRouterModel: string;
  nineRouterFastModel: string;
  nineRouterReasoningModel: string;
  nineRouterVisionModel: string;
  lockEnabled: boolean;
  onboardingCompleted?: boolean;
  activeProfileId?: number;
  hasApiKey: boolean;
  maskedApiKey: string;
}

export interface RouterHealth {
  checked: boolean;
  ok: boolean;
  modelCount: number;
  error?: string;
}

interface FinanceContextValue {
  settings: AppSettings | null;
  month: string;
  setMonth: (m: string) => void;
  shiftMonth: (delta: number) => void;
  resolvedTheme: 'light' | 'dark';
  toggleTheme: () => void;
  setThemePreference: (t: 'light' | 'dark' | 'system') => Promise<void>;
  format: (minor: number, opts?: { compact?: boolean; signed?: boolean }) => string;
  currency: string;
  routerHealth: RouterHealth;
  refreshRouterHealth: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  dataVersion: number;
  bumpDataVersion: () => void;
  isQuickAddOpen: boolean;
  openQuickAdd: () => void;
  closeQuickAdd: () => void;
  isCommandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  isOnboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  activeProfileId: number;
  setActiveProfile: (profileId: number) => Promise<void>;
  isOnline: boolean;
  pendingOfflineCount: number;
  refreshOfflineCount: () => Promise<void>;
  syncOfflineQueue: () => Promise<number>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function getDefaultMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState<string>(getDefaultMonth);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const [dataVersion, setDataVersion] = useState(0);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);

  const applyThemeClass = useCallback((pref: 'light' | 'dark' | 'system') => {
    if (typeof window === 'undefined') return;
    const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const actual: 'light' | 'dark' =
      pref === 'system' ? (isSystemDark ? 'dark' : 'light') : pref;
    setResolvedTheme(actual);
    document.documentElement.classList.toggle('dark', actual === 'dark');
    document.documentElement.style.colorScheme = actual;
  }, []);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: () => fetchJson<{ settings: AppSettings }>('/api/settings'),
    staleTime: 60_000,
  });

  const routerHealthQuery = useQuery({
    queryKey: queryKeys.routerHealth,
    queryFn: async (): Promise<RouterHealth> => {
      try {
        const res = await fetch('/api/ai/models', { cache: 'no-store' });
        const json = (await res.json()) as { ok: boolean; models?: unknown[]; error?: string };
        return {
          checked: true,
          ok: Boolean(json.ok),
          modelCount: Array.isArray(json.models) ? json.models.length : 0,
          error: json.error,
        };
      } catch {
        return {
          checked: true,
          ok: false,
          modelCount: 0,
          error: 'Unable to check 9Router status',
        };
      }
    },
    staleTime: 60_000,
    retry: 0,
  });

  const settings = settingsQuery.data?.settings ?? null;

  const refreshOfflineCount = useCallback(async () => {
    const count = await getOfflineQueueCount();
    setPendingOfflineCount(count);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
    void invalidateAllFinanceQueries(queryClient);
  }, [queryClient]);

  const syncOfflineQueue = useCallback(async () => {
    const { syncedCount, remainingCount } = await flushOfflineQueue();
    setPendingOfflineCount(remainingCount);
    if (syncedCount > 0) {
      bumpDataVersion();
    }
    return syncedCount;
  }, [bumpDataVersion]);

  useEffect(() => {
    const isDarkNow = document.documentElement.classList.contains('dark');
    setResolvedTheme(isDarkNow ? 'dark' : 'light');

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      const pref =
        (localStorage.getItem('finance_theme') as 'light' | 'dark' | 'system' | null) || 'system';
      if (pref === 'system') applyThemeClass('system');
    };
    media.addEventListener('change', onSystemChange);

    setIsOnline(navigator.onLine);
    void syncOfflineQueue();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const handleOnline = () => {
      setIsOnline(true);
      void syncOfflineQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      media.removeEventListener('change', onSystemChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [applyThemeClass, syncOfflineQueue]);

  useEffect(() => {
    if (!settings) return;
    const localPref = localStorage.getItem('finance_theme') as 'light' | 'dark' | 'system' | null;
    const effectivePref = localPref || settings.theme || 'system';
    if (!localPref && settings.theme) {
      localStorage.setItem('finance_theme', settings.theme);
    }
    applyThemeClass(effectivePref);
  }, [settings, applyThemeClass]);

  const refreshSettings = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
  }, [queryClient]);

  const refreshRouterHealth = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.routerHealth });
  }, [queryClient]);

  const setThemePreference = useCallback(
    async (pref: 'light' | 'dark' | 'system') => {
      localStorage.setItem('finance_theme', pref);
      applyThemeClass(pref);
      try {
        const res = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ theme: pref }),
        });
        if (res.ok) {
          const json = (await res.json()) as { settings: AppSettings };
          queryClient.setQueryData(queryKeys.settings, json);
        }
      } catch {
        // local preference still persisted
      }
    },
    [applyThemeClass, queryClient]
  );

  const setActiveProfile = useCallback(
    async (profileId: number) => {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeProfileId: profileId }),
      });
      if (res.ok) {
        const json = (await res.json()) as { settings: AppSettings };
        queryClient.setQueryData(queryKeys.settings, json);
        bumpDataVersion();
      }
    },
    [queryClient, bumpDataVersion]
  );

  const toggleTheme = useCallback(() => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    void setThemePreference(next);
  }, [resolvedTheme, setThemePreference]);

  const shiftMonth = useCallback(
    (delta: number) => {
      const [yStr, mStr] = month.split('-');
      const y = parseInt(yStr, 10) || new Date().getFullYear();
      const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
      const total = y * 12 + (m - 1) + delta;
      const ny = Math.floor(total / 12);
      const nm = (total % 12) + 1;
      setMonth(`${ny}-${String(nm).padStart(2, '0')}`);
    },
    [month]
  );

  const currency = settings?.currency || 'USD';
  const activeProfileId = settings?.activeProfileId ?? 1;

  const format = useCallback(
    (minor: number, opts?: { compact?: boolean; signed?: boolean }) =>
      formatMoney(minor, currency, opts),
    [currency]
  );

  const routerHealth: RouterHealth = routerHealthQuery.data ?? {
    checked: false,
    ok: false,
    modelCount: 0,
  };

  return (
    <FinanceContext.Provider
      value={{
        settings,
        month,
        setMonth,
        shiftMonth,
        resolvedTheme,
        toggleTheme,
        setThemePreference,
        format,
        currency,
        routerHealth,
        refreshRouterHealth,
        refreshSettings,
        dataVersion,
        bumpDataVersion,
        isQuickAddOpen,
        openQuickAdd: () => setIsQuickAddOpen(true),
        closeQuickAdd: () => setIsQuickAddOpen(false),
        isCommandPaletteOpen,
        openCommandPalette: () => setIsCommandPaletteOpen(true),
        closeCommandPalette: () => setIsCommandPaletteOpen(false),
        isOnboardingOpen,
        openOnboarding: () => setIsOnboardingOpen(true),
        closeOnboarding: () => setIsOnboardingOpen(false),
        activeProfileId,
        setActiveProfile,
        isOnline,
        pendingOfflineCount,
        refreshOfflineCount,
        syncOfflineQueue,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
