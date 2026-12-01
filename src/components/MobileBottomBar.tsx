'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftRight, Landmark, LayoutDashboard, LineChart, Plus } from 'lucide-react';
import { useFinance } from './FinanceContext';
import { useGlobalBurst } from './ny/BurstProvider';

export function MobileBottomBar() {
  const pathname = usePathname();
  const { openQuickAdd } = useFinance();
  const burst = useGlobalBurst();

  const itemClass = (href: string) =>
    `flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 rounded-[14px] px-1.5 py-1 text-[11px] font-semibold transition-colors ${
      pathname === href
        ? 'text-ny-pink-text'
        : 'text-ny-muted hover:text-ny-text'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-ny-line bg-ny-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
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
          onClick={(e) => {
            burst(e);
            openQuickAdd();
          }}
          aria-label="Quick Add Transaction"
          className="ny-press -mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-ny-guava text-ny-ink shadow-md ring-4 ring-ny-bg"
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
