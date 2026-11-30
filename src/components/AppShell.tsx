'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Landmark,
  LayoutDashboard,
  LineChart,
  Lock,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useFinance } from './FinanceContext';
import { TransactionModal } from './TransactionModal';
import { MotionButton, PageTransition } from './MotionPrimitives';
import { LockGate } from './LockGate';
import { MobileBottomBar } from './MobileBottomBar';
import { queryKeys } from '@/lib/query/keys';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/transactions', label: 'Spending & Budgets', icon: ArrowLeftRight },
  { href: '/loans', label: 'Loans & Debt', icon: Landmark },
  { href: '/savings', label: 'Savings & Accounts', icon: PiggyBank },
  { href: '/analytics', label: 'Forecast & Planning', icon: LineChart },
  { href: '/ai-advisor', label: 'AI Money Coach', icon: Bot },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const {
    settings,
    month,
    shiftMonth,
    resolvedTheme,
    toggleTheme,
    routerHealth,
    isQuickAddOpen,
    openQuickAdd,
    closeQuickAdd,
  } = useFinance();

  async function handleLockNow() {
    await fetch('/api/auth/lock', { method: 'POST' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.authStatus });
  }

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileNavOpen]);

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 dark:border-slate-800 dark:bg-slate-900/90 lg:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">FinSight</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Private &amp; Local
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-sky-50 dark:bg-sky-950/60"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600 dark:text-slate-400">AI Assistant</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                routerHealth.ok
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  routerHealth.ok ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {routerHealth.checked ? (routerHealth.ok ? 'Online' : 'Offline') : 'Checking'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {routerHealth.ok
              ? `${routerHealth.modelCount} AI model(s) ready.`
              : 'Your numbers are saved on this device. Start 9Router to use AI tips.'}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: -288 }}
              animate={{ x: 0 }}
              exit={{ x: -288 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative z-10 flex h-dvh w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl dark:bg-slate-900"
            >
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold">
                  <Wallet className="h-5 w-5 text-sky-600" />
                  <span>FinSight</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${
                        active
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-auto pt-6">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-400">AI Assistant</span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        routerHealth.ok
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          routerHealth.ok ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {routerHealth.checked ? (routerHealth.ok ? 'Online' : 'Offline') : 'Checking'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {routerHealth.ok
                      ? `${routerHealth.modelCount} AI model(s) ready.`
                      : 'Your numbers are saved on this device. Start 9Router to use AI tips.'}
                  </p>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/85 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Global Month Selector */}
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <MotionButton
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
                title="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </MotionButton>
              <span className="min-w-[84px] px-1.5 text-center text-xs font-semibold sm:min-w-[100px] sm:px-2 sm:text-sm">
                {formatMonthLabel(month)}
              </span>
              <MotionButton
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
                title="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </MotionButton>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              href="/ai-advisor"
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:inline-flex"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  routerHealth.ok ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              AI {routerHealth.ok ? 'Ready' : 'Offline'}
            </Link>

            <MotionButton
              type="button"
              onClick={openQuickAdd}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-500 sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="sr-only sm:not-sr-only">Add Transaction</span>
            </MotionButton>

            {settings?.lockEnabled && (
              <MotionButton
                type="button"
                onClick={handleLockNow}
                aria-label="Lock app"
                title="Lock app"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Lock className="h-4 w-4" />
              </MotionButton>
            )}

            <MotionButton
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </MotionButton>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-3.5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-6 lg:pb-6">
          <LockGate>
            <PageTransition routeKey={pathname}>{children}</PageTransition>
          </LockGate>
        </main>
      </div>

      <MobileBottomBar />
      <TransactionModal open={isQuickAddOpen} onClose={closeQuickAdd} />
    </div>
  );
}
