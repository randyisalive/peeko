'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Database,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CashFlowTrendChart,
  CategorySpendDonut,
  NetWorthTrendChart,
} from '@/components/DashboardCharts';
import { useFinance } from '@/components/FinanceContext';
import {
  AnimatedProgressBar,
  MotionButton,
  StaggerContainer,
  StaggerItem,
} from '@/components/MotionPrimitives';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface DashboardData {
  month: string;
  currency: string;
  hasData: boolean;
  cashFlow: {
    monthlyIncome: number;
    effectiveMonthlyIncome: number;
    monthlyExpenses: number;
    monthlyLoanPaymentsActual: number;
    monthlySavingsTransfers: number;
    netSavings: number;
    savingsRate: number;
  };
  safeToSpend: {
    monthlyIncome: number;
    fixedBills: number;
    minimumLoanPayments: number;
    savingsTargets: number;
    spentSoFar: number;
    monthlyDiscretionaryBudget: number;
    remainingMonthly: number;
    remainingWeekly: number;
    remainingDaily: number;
    usedPct: number;
    daysRemainingInMonth: number;
    status: 'healthy' | 'tight' | 'overspent';
  };
  netWorth: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
    liquidSavings: number;
  };
  creditUtilization?: {
    overallPct: number;
    totalBalance: number;
    totalLimit: number;
    overallStatus: string;
  };
  portfolioSummary?: {
    totalMarketValue: number;
    unrealizedGain: number;
    unrealizedGainPct: number;
  };
  overdueRecurring?: Array<{
    id: number;
    name: string;
    type: string;
    amount: number;
    nextDueDate: string;
  }>;
  dti: { ratioPct: number; band: string };
  emergencyFund: {
    monthsCovered: number;
    targetAmount: number;
    shortfall: number;
    progressPct: number;
    status: string;
  };
  categoryBreakdown: Array<{
    categoryId: number;
    name: string;
    color: string;
    spent: number;
    budget: number;
    pctUsed: number;
  }>;
  monthlyTrend: Array<{ month: string; income: number; expenses: number; netSavings: number }>;
  netWorthHistory: Array<{
    month: string;
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  }>;
  upcomingItems: Array<{
    id: string;
    kind: 'bill' | 'loan';
    name: string;
    dueDate: string;
    amount: number;
  }>;
  recentTransactions: Array<{
    id: number;
    date: string;
    description: string;
    type: string;
    amount: number;
    categoryName: string;
    categoryColor: string;
  }>;
  latestReport: {
    id: number;
    month: string;
    model: string;
    responseJson: string | null;
    rawMarkdown: string;
    createdAt: string;
  } | null;
}

export default function DashboardPage() {
  const { month, format, bumpDataVersion, openQuickAdd, openOnboarding } = useFinance();
  const [seeding, setSeeding] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.dashboard(month),
    queryFn: () =>
      fetchJson<DashboardData>(`/api/dashboard?month=${encodeURIComponent(month)}`),
    placeholderData: keepPreviousData,
  });

  async function handleLoadSampleData() {
    setSeeding(true);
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
      setSeeding(false);
    }
  }

  async function handleLogOverdue(id: number) {
    await fetch(`/api/recurring/${id}/log`, { method: 'POST' });
    bumpDataVersion();
  }

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const sts = data?.safeToSpend;
  const stsBadgeColor =
    sts?.status === 'overspent'
      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
      : sts?.status === 'tight'
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300';

  const latestParsed = (() => {
    if (!data?.latestReport?.responseJson) return null;
    try {
      return JSON.parse(data.latestReport.responseJson) as { executiveSummary?: string };
    } catch {
      return null;
    }
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monthly Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            See what came in, what went out, and what is left for everyday spending in {month}.
          </p>
        </div>
        {data && !data.hasData && (
          <MotionButton
            type="button"
            onClick={handleLoadSampleData}
            disabled={seeding}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-60"
          >
            <Database className="h-4 w-4" />
            {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
          </MotionButton>
        )}
      </div>

      {/* Empty State Onboarding Banner */}
      {data && !data.hasData && (
        <div className="rounded-2xl border border-dashed border-sky-300 bg-sky-50/70 p-6 dark:border-sky-800 dark:bg-sky-950/30">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Nothing tracked yet
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Try the app right away with 6 months of sample spending, loans, and savings goals — or add your first transaction below.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <MotionButton
                type="button"
                onClick={handleLoadSampleData}
                disabled={seeding}
                className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
              >
                {seeding ? 'Loading...' : 'Load Sample Data'}
              </MotionButton>
              <MotionButton
                type="button"
                onClick={openOnboarding}
                className="min-h-10 rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
              >
                <Sparkles className="mr-1.5 inline h-4 w-4" />
                1-Minute Setup
              </MotionButton>
              <MotionButton
                type="button"
                onClick={openQuickAdd}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Add First Transaction
              </MotionButton>
            </div>
          </div>
        </div>
      )}

      {/* Overdue Recurring Bills Alert */}
      <AnimatePresence>
        {data && data.overdueRecurring && data.overdueRecurring.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900 dark:bg-amber-950/30"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {data.overdueRecurring.length} upcoming bill(s) ready to mark as paid:
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.overdueRecurring.map((item) => (
                  <MotionButton
                    key={item.id}
                    type="button"
                    onClick={() => handleLogOverdue(item.id)}
                    className="inline-flex min-h-10 max-w-full items-center gap-1.5 whitespace-normal break-words rounded-xl bg-white px-3 py-1.5 text-left text-xs font-semibold text-amber-900 shadow-2xs hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>
                      Mark {item.name} paid ({format(item.amount)}) · due {item.nextDueDate}
                    </span>
                  </MotionButton>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top 4 KPI Cards */}
      {data && (
        <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Monthly Income</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-emerald-500" />
            </div>
            <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
              {format(data.cashFlow.monthlyIncome)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Expected monthly income: {format(data.cashFlow.effectiveMonthlyIncome)}
            </div>
          </StaggerItem>

          <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Total Spent</span>
              <ArrowDownRight className="h-4 w-4 shrink-0 text-rose-500" />
            </div>
            <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
              {format(data.cashFlow.monthlyExpenses)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Includes {format(data.cashFlow.monthlyLoanPaymentsActual)} in loan payments
            </div>
          </StaggerItem>

          <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Money Left Over</span>
              <TrendingUp className="h-4 w-4 shrink-0 text-sky-500" />
            </div>
            <div
              className={`mt-2 break-words text-xl font-bold sm:text-2xl ${
                data.cashFlow.netSavings >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {format(data.cashFlow.netSavings, { signed: true })}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Saved: <span className="font-semibold">{data.cashFlow.savingsRate}%</span> of income
            </div>
          </StaggerItem>

          <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Total Wealth</span>
              <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-500" />
            </div>
            <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
              {format(data.netWorth.netWorth)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              What you own minus what you owe
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Debt load: <span className="font-semibold">{data.dti.ratioPct}%</span> · Emergency backup:{' '}
              <span className="font-semibold">{data.emergencyFund.monthsCovered} mo</span>
              {data.creditUtilization && data.creditUtilization.totalLimit > 0 && (
                <> · Card used: <span className="font-semibold">{data.creditUtilization.overallPct}%</span></>
              )}
              {data.portfolioSummary && data.portfolioSummary.totalMarketValue > 0 && (
                <> · Investments: <span className="font-semibold">{format(data.portfolioSummary.totalMarketValue)}</span></>
              )}
            </div>
          </StaggerItem>
        </StaggerContainer>
      )}

      {/* Safe-to-Spend Hero Card */}
      {sts && (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">Safe to Spend</h2>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stsBadgeColor}`}>
                  {sts.status === 'overspent'
                    ? 'Over Budget'
                    : sts.status === 'tight'
                      ? 'Getting Tight'
                      : 'On Track'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Income minus bills, loan payments, savings goals, and spending so far ({sts.daysRemainingInMonth} days left this month)
              </p>
            </div>
            <Link
              href="/ai-advisor"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Get AI Money Tips
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:gap-4 md:grid-cols-3">
            <div className="min-w-0 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70 sm:p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Remaining This Month
              </div>
              <div
                className={`mt-1 break-words text-xl font-bold sm:text-2xl ${
                  sts.remainingMonthly < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                }`}
              >
                {format(sts.remainingMonthly)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                of {format(sts.monthlyDiscretionaryBudget)} free-to-spend budget
              </div>
            </div>

            <div className="min-w-0 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70 sm:p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Safe Per Week
              </div>
              <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                {format(sts.remainingWeekly)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Spread across the rest of the month
              </div>
            </div>

            <div className="min-w-0 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70 sm:p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Safe Per Day
              </div>
              <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                {format(sts.remainingDaily)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Per day for the next {sts.daysRemainingInMonth} days
              </div>
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Extra Spending Used: {format(sts.spentSoFar)}</span>
              <span>{sts.usedPct}% used</span>
            </div>
            <AnimatedProgressBar
              pct={sts.usedPct}
              heightClass="h-2.5"
              colorClass={
                sts.status === 'overspent'
                  ? 'bg-rose-500'
                  : sts.status === 'tight'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
              }
            />

            <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
              <div className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Income</div>
                <div className="truncate font-semibold text-emerald-600 dark:text-emerald-400">
                  +{format(sts.monthlyIncome)}
                </div>
              </div>
              <div className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Regular Bills</div>
                <div className="truncate font-semibold">−{format(sts.fixedBills)}</div>
              </div>
              <div className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Loan Payments</div>
                <div className="truncate font-semibold">−{format(sts.minimumLoanPayments)}</div>
              </div>
              <div className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Savings Goals</div>
                <div className="truncate font-semibold">−{format(sts.savingsTargets)}</div>
              </div>
              <div className="col-span-2 min-w-0 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800 sm:col-span-1">
                <div className="text-slate-500 dark:text-slate-400">Extra Spending</div>
                <div className="truncate font-semibold text-rose-600 dark:text-rose-400">
                  −{format(sts.spentSoFar)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Charts Row */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <h3 className="mb-3 text-base font-semibold">Spending by Category</h3>
            <CategorySpendDonut data={data.categoryBreakdown} />
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <h3 className="mb-3 text-base font-semibold">6-Month Income vs. Expenses</h3>
            <CashFlowTrendChart data={data.monthlyTrend} />
          </div>
        </div>
      )}

      {/* Bottom Grid */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold">Total Wealth Over Time</h3>
              <Link href="/savings" className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400">
                Manage Accounts →
              </Link>
            </div>
            <NetWorthTrendChart data={data.netWorthHistory} />
          </div>

          <div className="min-w-0 space-y-6">
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-sky-500" />
                  <h3 className="truncate text-base font-semibold">Upcoming Due Dates</h3>
                </div>
                <Link href="/transactions" className="shrink-0 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400">
                  View all
                </Link>
              </div>
              {data.upcomingItems.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No upcoming bills or loan due dates in the next 30 days.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {data.upcomingItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-900 dark:text-white">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.dueDate} · {item.kind === 'loan' ? 'Loan Payment' : 'Regular Bill'}
                        </div>
                      </div>
                      <div className="shrink-0 font-semibold">{format(item.amount)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Bot className="h-4 w-4 shrink-0 text-sky-500" />
                  <h3 className="truncate text-base font-semibold">Latest AI Checkup</h3>
                </div>
                <Link href="/ai-advisor" className="shrink-0 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400">
                  Open AI Coach →
                </Link>
              </div>
              {data.latestReport ? (
                <div className="space-y-2">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {data.latestReport.month} · Model: {data.latestReport.model || 'AI'}
                  </div>
                  <p className="line-clamp-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {latestParsed?.executiveSummary || data.latestReport.rawMarkdown}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No AI checkup yet. Open AI Money Coach to get simple tips on your spending, debt, and savings.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
