'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftRight, Landmark, LayoutDashboard, LineChart, Plus } from 'lucide-react';
import { useFinance } from './FinanceContext';

export function MobileBottomBar() {
  const pathname = usePathname();
  const { openQuickAdd } = useFinance();

  const itemClass = (href: string) =>
    `flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-medium transition-colors ${
      pathname === href
        ? 'text-sky-600 dark:text-sky-400'
        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden"
    >
      <div className="flex h-16 items-center justify-around px-1">
        <Link href="/" aria-current={pathname === '/' ? 'page' : undefined} className={itemClass('/')}>
          <LayoutDashboard className="h-5 w-5" />
          Home
        </Link>
        <Link
          href="/transactions"
          aria-current={pathname === '/transactions' ? 'page' : undefined}
          className={itemClass('/transactions')}
        >
          <ArrowLeftRight className="h-5 w-5" />
          Spending
        </Link>
        <button
          type="button"
          onClick={openQuickAdd}
          aria-label="Quick Add Transaction"
          className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-lg ring-4 ring-white transition hover:bg-sky-500 active:scale-95 dark:ring-slate-900"
        >
          <Plus className="h-6 w-6" />
        </button>
        <Link
          href="/loans"
          aria-current={pathname === '/loans' ? 'page' : undefined}
          className={itemClass('/loans')}
        >
          <Landmark className="h-5 w-5" />
          Loans
        </Link>
        <Link
          href="/analytics"
          aria-current={pathname === '/analytics' ? 'page' : undefined}
          className={itemClass('/analytics')}
        >
          <LineChart className="h-5 w-5" />
          Plan
        </Link>
      </div>
    </nav>
  );
}
