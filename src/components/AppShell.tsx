'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Bot,
  Bug,
  ChevronLeft,
  ChevronRight,
  Landmark,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_VERSION } from '@/lib/app/releases';
import { useFinance, type AuthUser } from './FinanceContext';
import { TransactionModal } from './TransactionModal';
import { CommandPalette } from './CommandPalette';
import { OnboardingWizard } from './OnboardingWizard';
import { AlertsDrawer } from './AlertsDrawer';
import { ChangelogModal, UpdateNoticeBanner } from './UpdateNotice';
import { BugReportModal } from './BugReportModal';
import { FeatureRequestModal } from './FeatureRequestModal';
import { MotionButton, PageTransition } from './MotionPrimitives';
import { MobileBottomBar } from './MobileBottomBar';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/transactions', label: 'Spending & Budgets', icon: ArrowLeftRight },
  { href: '/loans', label: 'Loans & Debt', icon: Landmark },
  { href: '/savings', label: 'Savings & Accounts', icon: PiggyBank },
  { href: '/analytics', label: 'Forecast & Planning', icon: LineChart },
  { href: '/ai-advisor', label: 'AI Money Coach', icon: Bot },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function SidebarSupportFooter({
  onOpenBugReport,
  onOpenFeatureRequest,
  onOpenChangelog,
}: {
  onOpenBugReport: () => void;
  onOpenFeatureRequest: () => void;
  onOpenChangelog: () => void;
}) {
  return (
    <div className="mb-3 space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onOpenBugReport}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800 lg:min-h-9"
        >
          <Bug className="h-3.5 w-3.5 shrink-0 text-rose-500" />
          <span>Report Bug</span>
        </button>
        <button
          type="button"
          onClick={onOpenFeatureRequest}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800 lg:min-h-9"
        >
          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>Feature Idea</span>
        </button>
      </div>
      <button
        type="button"
        onClick={onOpenChangelog}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800 lg:min-h-8"
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-500" />
        <span>What&apos;s New · v{APP_VERSION}</span>
      </button>
    </div>
  );
}

function UserAccountFooter({
  user,
  onSignOut,
}: {
  user: AuthUser | null;
  onSignOut: () => void;
}) {
  if (!user) return null;
  const initial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
      <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50">
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
            {initial}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
            {user.name}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {user.email}
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-rose-400"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginRoute = pathname === '/login' || Boolean(pathname?.startsWith('/login/'));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const {
    user,
    authLoading,
    signOut,
    month,
    shiftMonth,
    resolvedTheme,
    toggleTheme,
    isQuickAddOpen,
    openQuickAdd,
    closeQuickAdd,
    openCommandPalette,
    openBugReport,
    openFeatureRequest,
    openChangelog,
    isOnline,
    pendingOfflineCount,
    syncOfflineQueue,
  } = useFinance();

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

  if (isLoginRoute) {
    return <>{children}</>;
  }

  if (authLoading || !user) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
      </div>
    );
  }

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
  };

  const navItems = user?.isAdmin
    ? [...NAV_ITEMS, { href: '/admin/bugs', label: 'Admin Feedback', icon: ShieldAlert }]
    : NAV_ITEMS;

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 dark:border-slate-800 dark:bg-slate-900/90 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">FinSight</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Personal Finance
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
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

        <div className="mt-auto pt-3">
          <SidebarSupportFooter
            onOpenBugReport={openBugReport}
            onOpenFeatureRequest={openFeatureRequest}
            onOpenChangelog={openChangelog}
          />
          <UserAccountFooter user={user} onSignOut={() => void signOut()} />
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
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold">
                  <Wallet className="h-5 w-5 text-sky-600" />
                  <span>FinSight</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1">
                {navItems.map((item) => {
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

              <div className="mt-4 pt-2">
                <SidebarSupportFooter
                  onOpenBugReport={() => {
                    setMobileNavOpen(false);
                    openBugReport();
                  }}
                  onOpenFeatureRequest={() => {
                    setMobileNavOpen(false);
                    openFeatureRequest();
                  }}
                  onOpenChangelog={() => {
                    setMobileNavOpen(false);
                    openChangelog();
                  }}
                />
                <UserAccountFooter user={user} onSignOut={() => void signOut()} />
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-1.5 border-b border-slate-200 bg-white/85 px-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-10 sm:w-10 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <MotionButton
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 sm:h-9 sm:w-9"
                title="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </MotionButton>
              <span className="min-w-[68px] whitespace-nowrap px-1 text-center text-xs font-semibold sm:min-w-[100px] sm:px-2 sm:text-sm">
                {formatMonthLabel(month)}
              </span>
              <MotionButton
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 sm:h-9 sm:w-9"
                title="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </MotionButton>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            {(!isOnline || pendingOfflineCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  if (isOnline && pendingOfflineCount > 0) void syncOfflineQueue();
                }}
                title={
                  !isOnline
                    ? 'You are offline. New entries will sync later.'
                    : `${pendingOfflineCount} offline transaction(s) waiting to sync`
                }
                className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-0 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200 sm:h-10 sm:w-auto sm:px-2.5"
              >
                {!isOnline ? (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {!isOnline
                    ? pendingOfflineCount > 0
                      ? `Offline (${pendingOfflineCount})`
                      : 'Offline'
                    : `Sync (${pendingOfflineCount})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Quick search"
              title="Quick search (Cmd/Ctrl + K)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-10 sm:w-10 md:w-auto md:gap-2 md:px-3"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden text-xs font-medium md:inline">Search</span>
              <kbd className="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800 md:inline">
                ⌘K
              </kbd>
            </button>

            <MotionButton
              type="button"
              onClick={openQuickAdd}
              className="hidden h-10 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-500 sm:flex"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Add Transaction</span>
            </MotionButton>

            <AlertsDrawer />

            <MotionButton
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-10 sm:w-10"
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
          <UpdateNoticeBanner />
          <PageTransition routeKey={pathname}>{children}</PageTransition>
        </main>
      </div>

      <MobileBottomBar />
      <TransactionModal open={isQuickAddOpen} onClose={closeQuickAdd} />
      <CommandPalette />
      <OnboardingWizard />
      <ChangelogModal />
      <BugReportModal />
      <FeatureRequestModal />
    </div>
  );
}
