'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bot,
  Command,
  Landmark,
  LayoutDashboard,
  LineChart,
  PiggyBank,
  Plus,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useFinance } from './FinanceContext';
import { LenderIcon, TransactionIcon } from './FinanceIcons';
import { AnimatedModal } from './MotionPrimitives';
import { SearchInput } from './form';

interface SearchResults {
  transactions: Array<{ id: number; date: string; description: string; amount: number; type: string }>;
  accounts: Array<{ id: number; name: string; type: string; balance: number }>;
  loans: Array<{ id: number; name: string; lender: string; currentBalance: number }>;
  goals: Array<{ id: number; name: string; currentAmount: number; targetAmount: number }>;
  ious: Array<{ id: number; personName: string; description: string; amount: number; direction: string }>;
}

const QUICK_PAGES = [
  { href: '/', label: 'Overview Dashboard', icon: LayoutDashboard, keywords: 'home dashboard overview' },
  { href: '/transactions', label: 'Spending, Budgets & Rules', icon: ArrowLeftRight, keywords: 'transactions spending rules budgets' },
  { href: '/loans', label: 'Loans, Debt & IOUs', icon: Landmark, keywords: 'loans debt ious' },
  { href: '/savings', label: 'Savings, Accounts & Investments', icon: PiggyBank, keywords: 'savings goals investments net worth' },
  { href: '/analytics', label: 'Forecast, Snapshots & Taxes', icon: LineChart, keywords: 'analytics forecast tax snapshots' },
  { href: '/ai-advisor', label: 'AI Money Coach', icon: Bot, keywords: 'ai coach chat' },
  { href: '/settings', label: 'Settings, Sync & Workspaces', icon: Settings, keywords: 'settings sync backup workspace' },
];

export function CommandPalette() {
  const router = useRouter();
  const {
    isCommandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
    openQuickAdd,
    openOnboarding,
    isQuickAddOpen,
    isOnboardingOpen,
    format,
  } = useFinance();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isCommandPaletteOpen) closeCommandPalette();
        else openCommandPalette();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox');

      if (!isEditable && !isCommandPaletteOpen && !isQuickAddOpen && !isOnboardingOpen) {
        if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') {
          e.preventDefault();
          openQuickAdd();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isCommandPaletteOpen,
    isQuickAddOpen,
    isOnboardingOpen,
    openCommandPalette,
    closeCommandPalette,
    openQuickAdd,
  ]);

  useEffect(() => {
    if (!isCommandPaletteOpen) {
      setQuery('');
      setResults(null);
      return;
    }

    const q = query.trim();
    if (!q) {
      setResults(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
        if (res.ok) {
          setResults((await res.json()) as SearchResults);
        }
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [query, isCommandPaletteOpen]);

  function navigateTo(href: string) {
    closeCommandPalette();
    router.push(href);
  }

  const lowerQ = query.trim().toLowerCase();
  const filteredPages = QUICK_PAGES.filter(
    (p) => !lowerQ || p.label.toLowerCase().includes(lowerQ) || p.keywords.includes(lowerQ)
  );

  const hasResults =
    results &&
    (results.transactions.length > 0 ||
      results.accounts.length > 0 ||
      results.loans.length > 0 ||
      results.goals.length > 0 ||
      results.ious.length > 0);

  return (
    <AnimatedModal
      open={isCommandPaletteOpen}
      onClose={closeCommandPalette}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Command className="h-3.5 w-3.5" />
            <span>Quick Search &amp; Actions</span>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            Shortcuts: Cmd/Ctrl+K search · N add
          </span>
        </div>

        <SearchInput
          size="md"
          placeholder="Jump to page or search transactions, accounts, loans..."
          value={query}
          onChange={setQuery}
        />

        <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
          {/* Quick Actions */}
          {(!lowerQ || 'add transaction new expense'.includes(lowerQ)) && (
            <div className="space-y-1">
              <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Actions
              </div>
              <button
                type="button"
                onClick={() => {
                  closeCommandPalette();
                  openQuickAdd();
                }}
                className="flex min-h-10 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-100 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="h-4 w-4 text-sky-600" />
                  Add New Transaction
                </span>
                <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 dark:bg-slate-800">
                  N
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeCommandPalette();
                  openOnboarding();
                }}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-100 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
              >
                <Sparkles className="h-4 w-4 text-emerald-600" />
                Run 1-Minute Setup Wizard
              </button>
            </div>
          )}

          {/* Pages */}
          {filteredPages.length > 0 && (
            <div className="space-y-1">
              <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pages
              </div>
              {filteredPages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={page.href}
                    type="button"
                    onClick={() => navigateTo(page.href)}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Icon className="h-4 w-4 text-slate-400" />
                    {page.label}
                  </button>
                );
              })}
            </div>
          )}

          {loading && (
            <div className="px-2 py-2 text-xs text-slate-400">Searching your ledger...</div>
          )}

          {results && hasResults && (
            <div className="space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
              {results.transactions.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Transactions
                  </div>
                  {results.transactions.map((t) => (
                    <button
                      key={`tx-${t.id}`}
                      type="button"
                      onClick={() => navigateTo('/transactions')}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                        <TransactionIcon description={t.description} type={t.type} />
                        <span className="truncate">
                          {t.description}{' '}
                          <span className="text-slate-400">({t.date})</span>
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {format(t.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.accounts.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Accounts
                  </div>
                  {results.accounts.map((a) => (
                    <button
                      key={`acc-${a.id}`}
                      type="button"
                      onClick={() => navigateTo('/savings')}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2 truncate font-medium">
                        <Wallet className="h-3.5 w-3.5 text-sky-500" />
                        {a.name}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {format(a.balance)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.loans.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Loans
                  </div>
                  {results.loans.map((l) => (
                    <button
                      key={`loan-${l.id}`}
                      type="button"
                      onClick={() => navigateTo('/loans')}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        <LenderIcon name={l.lender || l.name} />
                        <span className="truncate">{l.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-rose-600">
                        {format(l.currentBalance)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.goals.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Savings Goals
                  </div>
                  {results.goals.map((g) => (
                    <button
                      key={`goal-${g.id}`}
                      type="button"
                      onClick={() => navigateTo('/savings')}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="truncate font-medium">{g.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-emerald-600">
                        {format(g.currentAmount)} / {format(g.targetAmount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.ious.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    IOUs &amp; Reimbursements
                  </div>
                  {results.ious.map((i) => (
                    <button
                      key={`iou-${i.id}`}
                      type="button"
                      onClick={() => navigateTo('/loans')}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2 truncate font-medium">
                        <Users className="h-3.5 w-3.5 text-indigo-500" />
                        {i.personName} — {i.description}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {format(i.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {results && !hasResults && !loading && (
            <div className="px-2 py-2 text-xs text-slate-400">
              No matching transactions, accounts, loans, or goals found.
            </div>
          )}
        </div>
      </div>
    </AnimatedModal>
  );
}
