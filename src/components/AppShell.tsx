'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeftRight,
  Bug,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Landmark,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  LogOut,
  Menu,
  Contrast,
  Coins,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_VERSION } from '@/lib/app/releases';
import { acquireScrollLock } from '@/lib/ui/scroll-lock';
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
import { PeekoMascot } from './ny/PeekoMascot';
import { Wordmark } from './ny/Wordmark';
import { useGlobalBurst } from './ny/BurstProvider';

const emptySubscribe = () => () => {};

interface NavItem {
  href: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  isPeeko?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/plan', label: 'Monthly Plan', icon: CalendarCheck },
  { href: '/transactions', label: 'Spending & Budgets', icon: ArrowLeftRight },
  { href: '/loans', label: 'Loans & Debt', icon: Landmark },
  { href: '/savings', label: 'Savings & Accounts', icon: Coins },
  { href: '/analytics', label: 'Forecast & Planning', icon: LineChart },
  { href: '/ai-advisor', label: 'Ask Peeko', isPeeko: true },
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
          className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-[14px] bg-ny-sidebar-hover px-2 py-2 text-[11px] font-semibold text-ny-sidebar-text transition-colors hover:text-ny-milk"
        >
          <Bug className="h-3.5 w-3.5 shrink-0 text-ny-guava" />
          <span>Report Bug</span>
        </button>
        <button
          type="button"
          onClick={onOpenFeatureRequest}
          className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-[14px] bg-ny-sidebar-hover px-2 py-2 text-[11px] font-semibold text-ny-sidebar-text transition-colors hover:text-ny-milk"
        >
          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-ny-mint" />
          <span>Feature Idea</span>
        </button>
      </div>
      <button
        type="button"
        onClick={onOpenChangelog}
        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[14px] bg-ny-sidebar-hover px-2.5 py-1.5 text-xs font-medium text-ny-sidebar-text transition-colors hover:text-ny-milk"
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-ny-blush" />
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
    <div className="border-t border-ny-sidebar-hover pt-3.5">
      <div className="flex items-center gap-2.5 rounded-[14px] bg-ny-sidebar-hover p-2.5">
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ny-guava text-xs font-bold text-ny-ink">
            {initial}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-ny-milk">
              {user.name}
            </span>
            {user.isDemo && (
              <span className="shrink-0 rounded-full bg-ny-mint/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ny-mint">
                Demo
              </span>
            )}
          </div>
          <div className="truncate text-[11px] text-ny-sidebar-text/80">
            {user.email}
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ny-sidebar-text transition-colors hover:bg-ny-sidebar hover:text-ny-guava"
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
  const [demoResetting, setDemoResetting] = useState(false);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const burst = useGlobalBurst();
  const {
    user,
    authLoading,
    signOut,
    bumpDataVersion,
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
    const releaseLock = acquireScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileNavOpen]);

  if (isLoginRoute) {
    return <>{children}</>;
  }

  if (authLoading || !user) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-ny-bg text-ny-text">
        <span className="ny-spinner h-7 w-7 text-ny-guava" aria-label="Loading" />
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

  const handleResetDemoData = async () => {
    if (demoResetting) return;
    setDemoResetting(true);
    try {
      const res = await fetch('/api/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_sample' }),
      });
      if (res.ok) {
        bumpDataVersion();
      }
    } finally {
      setDemoResetting(false);
    }
  };

  const navItems: NavItem[] = user?.isAdmin
    ? [
        ...NAV_ITEMS,
        { href: '/admin/users', label: 'Registered Users', icon: Users },
        { href: '/admin/bugs', label: 'Admin Feedback', icon: ShieldAlert },
      ]
    : NAV_ITEMS;

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-ny-bg text-ny-text">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[228px] shrink-0 flex-col border-r border-ny-sidebar-hover bg-ny-sidebar px-3.5 py-6 text-ny-sidebar-text lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-1.5">
          <PeekoMascot variant="icon" size={36} rimTone="sidebar" />
          <div className="text-[19px] text-ny-milk">
            <Wordmark tone="onDark" />
          </div>
        </div>

        <nav className="-mx-2 flex-1 space-y-1 overflow-x-hidden overflow-y-auto px-2 py-1.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-active={active ? 'true' : undefined}
                className={`ny-nav relative flex min-h-10 items-center gap-2.5 rounded-[14px] px-3 py-2 text-[13.5px] transition-[transform,background-color,color] duration-200 ${
                  active
                    ? 'bg-ny-guava font-bold text-ny-ink'
                    : 'font-semibold text-ny-sidebar-text hover:bg-ny-sidebar-hover hover:text-ny-milk'
                }`}
              >
                {item.isPeeko ? (
                  <PeekoMascot
                    variant="icon"
                    size={20}
                    rimTone={active ? 'guava' : 'sidebar'}
                    label=""
                  />
                ) : (
                  Icon && <Icon className="h-4 w-4 shrink-0" />
                )}
                <span className="leading-tight">{item.label}</span>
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
      {mobileNavOpen &&
        isClient &&
        createPortal(
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="ny-backdrop-in fixed inset-0 bg-ny-ink/60 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside
              data-drawer-scroll="true"
              className="ny-drawer-left-in relative z-10 flex h-dvh w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain bg-ny-sidebar p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ny-sidebar-text shadow-2xl"
            >
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <PeekoMascot variant="icon" size={34} rimTone="sidebar" />
                    <span className="text-[19px] text-ny-milk">
                      <Wordmark tone="onDark" />
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex h-11 w-11 items-center justify-center rounded-[14px] text-ny-sidebar-text transition-colors hover:bg-ny-sidebar-hover hover:text-ny-milk"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="-mx-1.5 flex-1 space-y-1 px-1.5 py-1">
                  {navItems.map((item) => {
                    const active = pathname === item.href;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        data-active={active ? 'true' : undefined}
                        onClick={() => setMobileNavOpen(false)}
                        className={`ny-nav flex min-h-[44px] items-center gap-3 rounded-[14px] px-3 py-2.5 text-sm ${
                          active
                            ? 'bg-ny-guava font-bold text-ny-ink'
                            : 'font-semibold text-ny-sidebar-text hover:bg-ny-sidebar-hover hover:text-ny-milk'
                        }`}
                      >
                        {item.isPeeko ? (
                          <PeekoMascot
                            variant="icon"
                            size={20}
                            rimTone={active ? 'guava' : 'sidebar'}
                            label=""
                          />
                        ) : (
                          Icon && <Icon className="h-4 w-4 shrink-0" />
                        )}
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
            </aside>
          </div>,
          document.body
        )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-1.5 border-b border-ny-line bg-ny-bg/90 px-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-md sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text transition-colors hover:border-ny-ink lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex shrink-0 items-center rounded-full border-[1.5px] border-ny-field bg-ny-card p-0.5">
              <MotionButton
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="flex h-10 w-9 items-center justify-center rounded-full text-ny-text transition-colors hover:bg-ny-track sm:h-9"
                title="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </MotionButton>
              <span className="min-w-[68px] whitespace-nowrap px-1 text-center text-xs font-bold tabular-nums text-ny-text sm:min-w-[96px] sm:px-2 sm:text-sm">
                {formatMonthLabel(month)}
              </span>
              <MotionButton
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="flex h-10 w-9 items-center justify-center rounded-full text-ny-text transition-colors hover:bg-ny-track sm:h-9"
                title="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </MotionButton>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {(!isOnline || pendingOfflineCount > 0) && (
              <button
                type="button"
                aria-label={
                  !isOnline
                    ? pendingOfflineCount > 0
                      ? `Offline (${pendingOfflineCount} pending)`
                      : 'Offline'
                    : `Sync ${pendingOfflineCount} offline transaction(s)`
                }
                onClick={() => {
                  if (isOnline && pendingOfflineCount > 0) void syncOfflineQueue();
                }}
                title={
                  !isOnline
                    ? 'You are offline. New entries will sync later.'
                    : `${pendingOfflineCount} offline transaction(s) waiting to sync`
                }
                className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-ny-blush bg-ny-pink-soft px-0 text-xs font-bold text-ny-pink-text sm:w-auto sm:px-3"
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
              className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text transition-colors hover:border-ny-ink md:w-auto md:gap-2 md:px-3.5"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden text-xs font-semibold md:inline">Search</span>
              <kbd className="hidden rounded-full bg-ny-track px-2 py-0.5 font-mono text-[10px] font-bold text-ny-muted md:inline">
                ⌘K
              </kbd>
            </button>

            <MotionButton
              type="button"
              onClick={(e) => {
                burst(e);
                openQuickAdd();
              }}
              className="ny-press hidden h-10 items-center justify-center gap-1.5 rounded-full bg-ny-guava px-4 text-sm font-bold text-ny-ink sm:flex"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Add Transaction</span>
            </MotionButton>

            <AlertsDrawer />

            <MotionButton
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text transition-colors hover:border-ny-ink"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-ny-mint" />
              ) : (
                <Contrast className="h-4 w-4" />
              )}
            </MotionButton>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1160px] flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-7 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8">
          {user.isDemo && (
            <div
              data-testid="demo-mode-banner"
              role="status"
              className="mb-4 flex flex-col gap-2.5 rounded-[18px] border border-ny-mint/50 bg-ny-mint-soft/70 px-4 py-3 text-xs text-ny-text sm:flex-row sm:items-center sm:justify-between dark:border-ny-mint/30 dark:bg-ny-mint-soft/40"
            >
              <div className="min-w-0">
                <span className="font-bold text-ny-mint-text">Demo Mode</span>
                <span className="text-ny-muted">
                  {' '}
                  — You&apos;re exploring a temporary sandbox account.
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={demoResetting}
                  onClick={() => void handleResetDemoData()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ny-field bg-ny-card px-3.5 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${demoResetting ? 'animate-spin' : ''}`} />
                  <span>{demoResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-ink px-3.5 py-1.5 text-xs font-bold text-ny-milk transition-opacity hover:opacity-90 dark:bg-ny-guava dark:text-ny-ink"
                >
                  <span>Exit Demo / Sign In</span>
                </button>
              </div>
            </div>
          )}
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
