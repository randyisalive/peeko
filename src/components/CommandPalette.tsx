'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Command,
  Landmark,
  LayoutDashboard,
  LineChart,
  Coins,
  Plus,
  Settings,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from './FinanceContext';
import { LenderIcon, TransactionIcon } from './FinanceIcons';
import { AnimatedModal } from './MotionPrimitives';
import { SearchInput } from './form';
import { PeekoMascot } from './ny/PeekoMascot';

interface SearchResults {
  transactions: Array<{ id: number; date: string; description: string; amount: number; type: string }>;
  accounts: Array<{ id: number; name: string; type: string; balance: number }>;
  loans: Array<{ id: number; name: string; lender: string; currentBalance: number }>;
  goals: Array<{ id: number; name: string; currentAmount: number; targetAmount: number }>;
  ious: Array<{ id: number; personName: string; description: string; amount: number; direction: string }>;
}

interface QuickPageItem {
  href: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  isPeeko?: boolean;
  keywords: string;
}

const QUICK_PAGES: QuickPageItem[] = [
  { href: '/', label: 'Overview Dashboard', icon: LayoutDashboard, keywords: 'home dashboard overview' },
  { href: '/transactions', label: 'Spending, Budgets & Rules', icon: ArrowLeftRight, keywords: 'transactions spending rules budgets' },
  { href: '/loans', label: 'Loans, Debt & IOUs', icon: Landmark, keywords: 'loans debt ious' },
  { href: '/savings', label: 'Savings, Accounts & Investments', icon: Coins, keywords: 'savings goals investments net worth' },
  { href: '/analytics', label: 'Forecast, Snapshots & Taxes', icon: LineChart, keywords: 'analytics forecast tax snapshots' },
  { href: '/ai-advisor', label: 'Ask Peeko (Assistant)', isPeeko: true, keywords: 'peeko ai coach assistant chat tips' },
  { href: '/settings', label: 'Settings & Sync', icon: Settings, keywords: 'settings sync backup' },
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
          <div className="flex items-center gap-2 text-xs font-bold text-ny-muted">
            <Command className="h-3.5 w-3.5" />
            <span>Quick Search &amp; Actions</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="hidden rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-semibold text-ny-muted sm:inline">
              Shortcuts: Cmd/Ctrl+K search · N add
            </span>
            <button
              type="button"
              aria-label="Close quick search"
              onClick={closeCommandPalette}
              className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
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
              <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                Quick Actions
              </div>
              <button
                type="button"
                onClick={() => {
                  closeCommandPalette();
                  openQuickAdd();
                }}
                className="flex min-h-10 w-full items-center justify-between rounded-[14px] px-3 py-2 text-left text-sm font-semibold text-ny-text transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="h-4 w-4 text-ny-guava" />
                  Add New Transaction
                </span>
                <kbd className="rounded-full bg-ny-track px-2 py-0.5 font-mono text-[10px] font-bold text-ny-muted">
                  N
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeCommandPalette();
                  openOnboarding();
                }}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-left text-sm font-semibold text-ny-text transition-colors hover:bg-ny-mint-soft hover:text-ny-mint-text"
              >
                <Sparkles className="h-4 w-4 text-ny-mint-text" />
                Run 1-Minute Setup Wizard
              </button>
            </div>
          )}

          {/* Pages */}
          {filteredPages.length > 0 && (
            <div className="space-y-1">
              <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                Pages
              </div>
              {filteredPages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={page.href}
                    type="button"
                    onClick={() => navigateTo(page.href)}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-left text-sm font-medium text-ny-text transition-colors hover:bg-ny-track"
                  >
                    {page.isPeeko ? (
                      <PeekoMascot variant="icon" size={18} rimTone="card" label="" />
                    ) : (
                      Icon && <Icon className="h-4 w-4 text-ny-muted" />
                    )}
                    {page.label}
                  </button>
                );
              })}
            </div>
          )}

          {loading && (
            <div className="px-2 py-2 text-xs text-ny-muted">Searching your ledger...</div>
          )}

          {results && hasResults && (
            <div className="space-y-2 border-t border-ny-line pt-2">
              {results.transactions.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                    Transactions
                  </div>
                  {results.transactions.map((t) => (
                    <button
                      key={`tx-${t.id}`}
                      type="button"
                      onClick={() => navigateTo('/transactions')}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] px-2.5 py-1.5 text-xs transition-colors hover:bg-ny-track"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-ny-text">
                        <TransactionIcon description={t.description} type={t.type} />
                        <span className="truncate">
                          {t.description}{' '}
                          <span className="text-ny-muted">({t.date})</span>
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-text">
                        {format(t.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.accounts.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                    Accounts
                  </div>
                  {results.accounts.map((a) => (
                    <button
                      key={`acc-${a.id}`}
                      type="button"
                      onClick={() => navigateTo('/savings')}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] px-2.5 py-1.5 text-xs transition-colors hover:bg-ny-track"
                    >
                      <span className="flex items-center gap-2 truncate font-medium text-ny-text">
                        <Wallet className="h-3.5 w-3.5 text-ny-guava" />
                        {a.name}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-text">
                        {format(a.balance)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.loans.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                    Loans
                  </div>
                  {results.loans.map((l) => (
                    <button
                      key={`loan-${l.id}`}
                      type="button"
                      onClick={() => navigateTo('/loans')}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] px-2.5 py-1.5 text-xs transition-colors hover:bg-ny-track"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-ny-text">
                        <LenderIcon name={l.lender || l.name} />
                        <span className="truncate">{l.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-pink-text">
                        {format(l.currentBalance)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.goals.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                    Savings Goals
                  </div>
                  {results.goals.map((g) => (
                    <button
                      key={`goal-${g.id}`}
                      type="button"
                      onClick={() => navigateTo('/savings')}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] px-2.5 py-1.5 text-xs transition-colors hover:bg-ny-track"
                    >
                      <span className="truncate font-medium text-ny-text">{g.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-mint-text">
                        {format(g.currentAmount)} / {format(g.targetAmount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.ious.length > 0 && (
                <div>
                  <div className="px-1 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                    IOUs &amp; Reimbursements
                  </div>
                  {results.ious.map((i) => (
                    <button
                      key={`iou-${i.id}`}
                      type="button"
                      onClick={() => navigateTo('/loans')}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] px-2.5 py-1.5 text-xs transition-colors hover:bg-ny-track"
                    >
                      <span className="flex items-center gap-2 truncate font-medium text-ny-text">
                        <Users className="h-3.5 w-3.5 text-ny-lilac" />
                        {i.personName} — {i.description}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-text">
                        {format(i.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {results && !hasResults && !loading && (
            <div className="px-2 py-2 text-xs text-ny-muted">
              No matching transactions, accounts, loans, or goals found.
            </div>
          )}
        </div>
      </div>
    </AnimatedModal>
  );
}
