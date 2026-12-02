'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CashFlowTrendChart,
  CategorySpendBar,
  NetWorthTrendChart,
} from '@/components/DashboardCharts';
import { useFinance } from '@/components/FinanceContext';
import { MotionButton } from '@/components/MotionPrimitives';
import { EyeLogo, HeroEye } from '@/components/ny/EyeLogo';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { useTween } from '@/components/ny/useTween';
import {
  NyBanner,
  NyButton,
  NyCard,
  NyCheckCircle,
  NyEmptyState,
  NyInfoTooltip,
  NyPageHeader,
  NyPill,
  NyStatCard,
} from '@/components/ny/ui';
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
  const burst = useGlobalBurst();
  const [paidIds, setPaidIds] = useState<Record<number, boolean>>({});

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.dashboard(month),
    queryFn: () =>
      fetchJson<DashboardData>(`/api/dashboard?month=${encodeURIComponent(month)}`),
    placeholderData: keepPreviousData,
  });

  const sts = data?.safeToSpend;
  const tweenDaily = useTween(sts?.remainingDaily ?? 0);
  const tweenWeekly = useTween(sts?.remainingWeekly ?? 0);
  const tweenMonthly = useTween(sts?.remainingMonthly ?? 0);
  const tweenIncome = useTween(data?.cashFlow.monthlyIncome ?? 0);
  const tweenExpenses = useTween(data?.cashFlow.monthlyExpenses ?? 0);
  const tweenNet = useTween(data?.cashFlow.netSavings ?? 0);
  const tweenWealth = useTween(data?.netWorth.netWorth ?? 0);

  async function handleLogOverdue(id: number, e?: React.MouseEvent<HTMLElement>) {
    if (e) burst(e);
    setPaidIds((prev) => ({ ...prev, [id]: true }));
    try {
      await fetch(`/api/recurring/${id}/log`, { method: 'POST' });
      bumpDataVersion();
    } catch {
      setPaidIds((prev) => ({ ...prev, [id]: false }));
    }
  }

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-[22px] bg-ny-track" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[22px] bg-ny-track" />
          ))}
        </div>
      </div>
    );
  }

  const latestParsed = (() => {
    if (!data?.latestReport?.responseJson) return null;
    try {
      return JSON.parse(data.latestReport.responseJson) as { executiveSummary?: string };
    } catch {
      return null;
    }
  })();

  const overdueBills = data?.overdueRecurring ?? [];

  return (
    <div className="space-y-6">
      <NyPageHeader
        title="Monthly Overview"
        subtitle={`See what came in, what went out, and what is left for everyday spending in ${month}.`}
      />

      {/* Empty State Onboarding Banner */}
      {data && !data.hasData && (
        <NyEmptyState
          icon={<EyeLogo size={52} variant="mark" />}
          title="Nothing tracked yet"
          description="Set up your starter accounts with the 1-minute wizard or add your first transaction below."
          action={
            <>
              <NyButton variant="primary" onClick={openOnboarding} burstOnClick>
                <Sparkles className="h-4 w-4" />
                1-Minute Setup
              </NyButton>
              <NyButton variant="outline" onClick={openQuickAdd}>
                Add First Transaction
              </NyButton>
            </>
          }
        />
      )}

      {/* Overdue Recurring Bills Alert */}
      {overdueBills.length > 0 && (
        <div className="ny-fade-up overflow-hidden">
          <NyBanner tone="pink">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-ny-pink-text">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {overdueBills.length} upcoming bill(s) ready to mark as paid:
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {overdueBills.map((item) => (
                  <MotionButton
                    key={item.id}
                    type="button"
                    onClick={(e) => void handleLogOverdue(item.id, e)}
                    className="inline-flex min-h-10 max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full border border-ny-blush bg-ny-card px-3.5 py-1.5 text-left text-xs font-bold text-ny-text transition-colors hover:border-ny-guava"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ny-mint-text" />
                    <span>
                      Mark {item.name} paid ({format(item.amount)}) · due {item.nextDueDate}
                    </span>
                  </MotionButton>
                ))}
              </div>
            </div>
          </NyBanner>
        </div>
      )}

      {/* Safe-to-Spend Ink Hero Card + Bills Due Soon */}
      {sts && (
        <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <section className="ny-rise min-w-0 rounded-[22px] border border-transparent bg-ny-ink p-5 text-ny-milk shadow-(--ny-shadow-card) dark:border-ny-line sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-semibold text-ny-milk/85">
                  Safe to Spend
                </span>
                <NyInfoTooltip
                  label="Safe to Spend"
                  tone="ink"
                  text="Money you can freely spend per day, week, or month after setting aside regular bills, loan minimums, and savings goals."
                />
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                    sts.status === 'overspent'
                      ? 'bg-ny-guava text-ny-ink'
                      : sts.status === 'tight'
                        ? 'bg-ny-pink-soft text-ny-pink-text'
                        : 'bg-ny-mint text-ny-ink'
                  }`}
                >
                  {sts.status === 'overspent'
                    ? 'Over Budget'
                    : sts.status === 'tight'
                      ? 'Getting Tight'
                      : 'On Track'}
                </span>
              </div>
              <Link
                href="/ai-advisor"
                className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-sidebar-hover px-3.5 py-1.5 text-xs font-bold text-ny-milk transition-colors hover:bg-ny-guava hover:text-ny-ink"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Get AI Money Tips
              </Link>
            </div>

            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
              <HeroEye size={132} variant="ink" follow className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold tracking-wide text-ny-sidebar-text uppercase">
                  Safe to spend today
                </div>
                <div
                  className={`mt-1 break-words font-display text-3xl font-semibold tabular-nums sm:text-4xl ${
                    sts.remainingDaily < 0 ? 'text-ny-blush' : 'text-ny-milk'
                  }`}
                >
                  {format(Math.round(tweenDaily))}
                </div>
                <p className="mt-1 text-xs text-ny-sidebar-text">
                  Per week: <strong className="text-ny-milk">{format(Math.round(tweenWeekly))}</strong> ·
                  This month:{' '}
                  <strong className="text-ny-milk">{format(Math.round(tweenMonthly))}</strong> of{' '}
                  {format(sts.monthlyDiscretionaryBudget)} ({sts.daysRemainingInMonth}d left)
                </p>

                <div className="mt-4">
                  <div className="mb-1.5 flex justify-between text-xs text-ny-sidebar-text">
                    <span>Extra Spending Used: {format(sts.spentSoFar)}</span>
                    <span className="font-bold text-ny-milk">{sts.usedPct}% used</span>
                  </div>
                  <div className="ny-bar h-2.5 w-full overflow-hidden rounded-[9px] bg-ny-sidebar-hover">
                    <i
                      className="bg-ny-guava"
                      style={{ width: `${Math.min(100, Math.max(0, sts.usedPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
              <div className="min-w-0 rounded-[14px] bg-ny-sidebar-hover/90 px-3 py-2">
                <div className="text-ny-sidebar-text">Income</div>
                <div className="truncate font-bold text-ny-mint">
                  +{format(sts.monthlyIncome)}
                </div>
              </div>
              <div className="min-w-0 rounded-[14px] bg-ny-sidebar-hover/90 px-3 py-2">
                <div className="text-ny-sidebar-text">Regular Bills</div>
                <div className="truncate font-bold text-ny-milk">−{format(sts.fixedBills)}</div>
              </div>
              <div className="min-w-0 rounded-[14px] bg-ny-sidebar-hover/90 px-3 py-2">
                <div className="text-ny-sidebar-text">Loan Payments</div>
                <div className="truncate font-bold text-ny-milk">
                  −{format(sts.minimumLoanPayments)}
                </div>
              </div>
              <div className="min-w-0 rounded-[14px] bg-ny-sidebar-hover/90 px-3 py-2">
                <div className="text-ny-sidebar-text">Savings Goals</div>
                <div className="truncate font-bold text-ny-milk">−{format(sts.savingsTargets)}</div>
              </div>
              <div className="col-span-2 min-w-0 rounded-[14px] bg-ny-sidebar-hover/90 px-3 py-2 sm:col-span-1">
                <div className="text-ny-sidebar-text">Extra Spending</div>
                <div className="truncate font-bold text-ny-blush">−{format(sts.spentSoFar)}</div>
              </div>
            </div>
          </section>

          <NyCard className="flex flex-col justify-between">
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1">
                  <h2 className="truncate font-display text-lg font-semibold text-ny-text">Bills due soon</h2>
                  <NyInfoTooltip
                    label="Bills due soon"
                    text="Upcoming regular bills and loan payments due soon. Tap the check circle to record a payment and update Free-to-spend left."
                  />
                </div>
                <Link
                  href="/transactions"
                  className="shrink-0 text-xs font-bold text-ny-pink-text hover:underline"
                >
                  Manage →
                </Link>
              </div>

              {overdueBills.length === 0 && (data?.upcomingItems?.length ?? 0) === 0 ? (
                <p className="rounded-[16px] bg-ny-bg/60 p-4 text-xs text-ny-muted">
                  All caught up — no overdue or upcoming bills due in the next 30 days.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {overdueBills.map((item) => {
                    const checked = Boolean(paidIds[item.id]);
                    return (
                      <li
                        key={`due-now-${item.id}`}
                        className="flex items-center justify-between gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <NyCheckCircle
                            checked={checked}
                            onClick={(e) => void handleLogOverdue(item.id, e)}
                            ariaLabel={`Mark ${item.name} as paid`}
                            disabled={checked}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-ny-text">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-ny-pink-text">
                              Due {item.nextDueDate}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-display text-sm font-semibold tabular-nums text-ny-text">
                          {format(item.amount)}
                        </span>
                      </li>
                    );
                  })}

                  {(data?.upcomingItems ?? []).slice(0, Math.max(0, 4 - overdueBills.length)).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-[16px] border border-ny-line bg-ny-bg/60 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-ny-text">{item.name}</div>
                        <div className="text-[11px] text-ny-muted">
                          {item.dueDate} · {item.kind === 'loan' ? 'Loan Payment' : 'Regular Bill'}
                        </div>
                      </div>
                      <span className="shrink-0 font-display text-sm font-semibold tabular-nums text-ny-text">
                        {format(item.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-ny-line pt-3 text-xs text-ny-muted">
              <span>Free-to-spend left:</span>
              <NyPill tone={sts.remainingMonthly >= 0 ? 'mint' : 'pink'}>
                {format(sts.remainingMonthly)}
              </NyPill>
            </div>
          </NyCard>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      {data && (
        <div className="ny-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NyStatCard
            label="Monthly Income"
            value={format(Math.round(tweenIncome))}
            tone="mint"
            icon={<ArrowUpRight className="h-4 w-4 text-ny-mint-text" />}
            helpText="Total income received this month compared against your expected monthly baseline."
            sub={`Expected monthly income: ${format(data.cashFlow.effectiveMonthlyIncome)}`}
          />

          <NyStatCard
            label="Total Spent"
            value={format(Math.round(tweenExpenses))}
            tone="default"
            icon={<ArrowDownRight className="h-4 w-4 text-ny-pink-text" />}
            helpText="Combined expenses and loan payments recorded in the selected month."
            sub={`Includes ${format(data.cashFlow.monthlyLoanPaymentsActual)} in loan payments`}
          />

          <NyStatCard
            label="Money Left Over"
            value={format(Math.round(tweenNet), { signed: true })}
            tone={data.cashFlow.netSavings >= 0 ? 'mint' : 'pink'}
            icon={<TrendingUp className="h-4 w-4 text-ny-guava" />}
            helpText="Monthly income minus total spending and loan payments, shown with your savings rate."
            sub={
              <span>
                Saved: <strong className="text-ny-text">{data.cashFlow.savingsRate}%</strong> of income
              </span>
            }
          />

          <NyStatCard
            label="Total Wealth"
            value={format(Math.round(tweenWealth))}
            icon={<ShieldCheck className="h-4 w-4 text-ny-mint-text" />}
            helpText="Your net worth: cash, bank accounts, and investments minus remaining loans and card debt."
            sub={
              <div className="space-y-0.5">
                <div>What you own minus what you owe</div>
                <div>
                  Debt load: <strong className="text-ny-text">{data.dti.ratioPct}%</strong> ·
                  Emergency backup:{' '}
                  <strong className="text-ny-text">{data.emergencyFund.monthsCovered} mo</strong>
                  {data.creditUtilization && data.creditUtilization.totalLimit > 0 && (
                    <>
                      {' '}
                      · Card used:{' '}
                      <strong className="text-ny-text">{data.creditUtilization.overallPct}%</strong>
                    </>
                  )}
                  {data.portfolioSummary && data.portfolioSummary.totalMarketValue > 0 && (
                    <>
                      {' '}
                      · Investments:{' '}
                      <strong className="text-ny-text">
                        {format(data.portfolioSummary.totalMarketValue)}
                      </strong>
                    </>
                  )}
                </div>
              </div>
            }
          />
        </div>
      )}

      {/* Charts Row */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <NyCard>
            <div className="mb-3 flex items-center gap-1.5">
              <h3 className="font-display text-base font-semibold text-ny-text">
                Spending by Category
              </h3>
              <NyInfoTooltip
                label="Spending by Category"
                text="Proportion of this month's expenses across categories. Hover or focus a bar segment to highlight its category."
              />
            </div>
            <CategorySpendBar data={data.categoryBreakdown} />
          </NyCard>

          <NyCard>
            <div className="mb-3 flex items-center gap-1.5">
              <h3 className="font-display text-base font-semibold text-ny-text">
                6-Month Income vs. Expenses
              </h3>
              <NyInfoTooltip
                label="6-Month Income vs. Expenses"
                text="Compares your monthly money coming in against total spending over the past 6 months to spot surplus or overspending trends."
              />
            </div>
            <CashFlowTrendChart data={data.monthlyTrend} />
          </NyCard>
        </div>
      )}

      {/* Bottom Grid */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-3">
          <NyCard className="lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="font-display text-base font-semibold text-ny-text">
                  Total Wealth Over Time
                </h3>
                <NyInfoTooltip
                  label="Total Wealth Over Time"
                  text="Monthly trend of your net worth (total assets minus liabilities) captured from saved snapshots."
                />
              </div>
              <Link
                href="/savings"
                className="text-xs font-bold text-ny-pink-text hover:underline"
              >
                Manage Accounts →
              </Link>
            </div>
            <NetWorthTrendChart data={data.netWorthHistory} />
          </NyCard>

          <div className="min-w-0 space-y-6">
            <NyCard>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-ny-guava" />
                  <h3 className="truncate font-display text-base font-semibold text-ny-text">
                    Upcoming Due Dates
                  </h3>
                  <NyInfoTooltip
                    label="Upcoming Due Dates"
                    text="Scheduled regular bills and minimum loan payments due within the next 30 days."
                  />
                </div>
                <Link
                  href="/transactions"
                  className="shrink-0 text-xs font-bold text-ny-pink-text hover:underline"
                >
                  View all
                </Link>
              </div>
              {data.upcomingItems.length === 0 ? (
                <p className="text-xs text-ny-muted">
                  No upcoming bills or loan due dates in the next 30 days.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {data.upcomingItems.map((item) => (
                    <li
                      key={`upcoming-${item.id}`}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-ny-text">{item.name}</div>
                        <div className="text-[11px] text-ny-muted">
                          {item.dueDate} · {item.kind === 'loan' ? 'Loan Payment' : 'Regular Bill'}
                        </div>
                      </div>
                      <div className="shrink-0 font-bold text-ny-text">{format(item.amount)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </NyCard>

            <NyCard>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Bot className="h-4 w-4 shrink-0 text-ny-guava" />
                  <h3 className="truncate font-display text-base font-semibold text-ny-text">
                    Latest AI Checkup
                  </h3>
                  <NyInfoTooltip
                    label="Latest AI Checkup"
                    text="Your most recent AI Money Coach summary highlighting spending balance and recommended actions."
                  />
                </div>
                <Link
                  href="/ai-advisor"
                  className="shrink-0 text-xs font-bold text-ny-pink-text hover:underline"
                >
                  Open AI Coach →
                </Link>
              </div>
              {data.latestReport ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-ny-muted">
                    {data.latestReport.month}
                  </div>
                  <p className="line-clamp-4 text-xs leading-relaxed text-ny-muted">
                    {latestParsed?.executiveSummary || data.latestReport.rawMarkdown}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-ny-muted">
                  No AI checkup yet. Open AI Money Coach to get simple tips on your spending, debt, and savings.
                </p>
              )}
            </NyCard>
          </div>
        </div>
      )}
    </div>
  );
}
