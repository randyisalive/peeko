'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  Save,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { CurrencyInput, FormField } from '@/components/form';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import {
  NyBanner,
  NyButton,
  NyCard,
  NyInfoTooltip,
  NyPageHeader,
  NyPill,
  NyStatCard,
} from '@/components/ny/ui';
import { fromMinor, toMinor } from '@/lib/finance/currency';
import { CashLoanSimulatorCard } from './CashLoanSimulatorCard';
import type {
  CommitmentItemStatus,
  CommitmentLineItem,
  MonthlyPlanResult,
} from '@/lib/finance/income-plan';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface PlanApiResponse {
  month: string;
  currency: string;
  monthlyPlan: MonthlyPlanResult;
}

function statusPillProps(status: CommitmentItemStatus): {
  tone: 'mint' | 'pink' | 'ink' | 'neutral';
  label: string;
} {
  if (status === 'paid') return { tone: 'mint', label: 'Paid' };
  if (status === 'overdue') return { tone: 'pink', label: 'Overdue' };
  if (status === 'due_before_payday') return { tone: 'ink', label: 'Due before payday' };
  return { tone: 'neutral', label: 'Upcoming' };
}

function CommitmentRow({
  item,
  format,
}: {
  item: CommitmentLineItem;
  format: (minor: number) => string;
}) {
  const pill = statusPillProps(item.status);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-bold text-ny-text">{item.name}</span>
          <NyPill tone={pill.tone} className="text-[10px]">
            {pill.label}
          </NyPill>
        </div>
        <div className="mt-0.5 text-[11px] tabular-nums text-ny-muted">
          {item.dueDate ? `Due ${item.dueDate} · ` : ''}
          Paid {format(item.paidAmount)} of {format(item.plannedAmount)}
        </div>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <div className="font-display text-sm font-semibold text-ny-text">
          {format(item.plannedAmount)}
        </div>
        {item.remainingAmount > 0 && item.paidAmount > 0 && (
          <div className="text-[11px] font-semibold text-ny-pink-text">
            {format(item.remainingAmount)} left
          </div>
        )}
      </div>
    </li>
  );
}

export default function MonthlyPlanPage() {
  const { month, format, currency, bumpDataVersion } = useFinance();
  const burst = useGlobalBurst();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.monthlyPlan(month),
    queryFn: () =>
      fetchJson<PlanApiResponse>(`/api/plan?month=${encodeURIComponent(month)}`),
    placeholderData: keepPreviousData,
  });

  const plan = data?.monthlyPlan;

  const [overrideInput, setOverrideInput] = useState('');
  const [bufferInput, setBufferInput] = useState('0');
  const [extraSavingsInput, setExtraSavingsInput] = useState('0');
  const [extraDebtInput, setExtraDebtInput] = useState('0');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [loggingIncomeId, setLoggingIncomeId] = useState<number | null>(null);

  useEffect(() => {
    if (!plan) return;
    setOverrideInput(
      plan.planConfig.expectedIncomeOverride !== null
        ? String(fromMinor(plan.planConfig.expectedIncomeOverride))
        : ''
    );
    setBufferInput(String(fromMinor(plan.planConfig.bufferMinor)));
    setExtraSavingsInput(String(fromMinor(plan.planConfig.extraSavingsMinor)));
    setExtraDebtInput(String(fromMinor(plan.planConfig.extraDebtMinor)));
    setNotesInput(plan.planConfig.notes || '');
  }, [plan, month, currency]);

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(null);
    try {
      const cleanedOverride = overrideInput.trim();
      const expectedIncomeOverride = cleanedOverride ? toMinor(cleanedOverride) : null;
      const res = await fetch('/api/plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          expectedIncomeOverride,
          bufferMinor: toMinor(bufferInput || '0'),
          extraSavingsMinor: toMinor(extraSavingsInput || '0'),
          extraDebtMinor: toMinor(extraDebtInput || '0'),
          notes: notesInput.trim(),
        }),
      });
      if (res.ok) {
        bumpDataVersion();
        burst();
        setSavedBanner(`Monthly plan for ${month} saved.`);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleAutoFillFromData() {
    if (!plan) return;
    setOverrideInput('');
    const baseIncome = plan.income.plannedRecurringIncome || plan.income.received;
    const suggestedBuffer = baseIncome > 0 ? Math.round(baseIncome * 0.05) : 0;
    setBufferInput(String(fromMinor(suggestedBuffer)));
    setExtraSavingsInput('0');
    setExtraDebtInput('0');
    setSavedBanner('Suggested 5% buffer filled from your scheduled income. Click Save Plan to apply.');
  }

  async function handleRecordIncome(sourceId: number, e?: React.MouseEvent<HTMLElement>) {
    if (e) burst(e);
    setLoggingIncomeId(sourceId);
    try {
      const res = await fetch(`/api/recurring/${sourceId}/log`, { method: 'POST' });
      if (res.ok) {
        bumpDataVersion();
      }
    } finally {
      setLoggingIncomeId(null);
    }
  }

  if (isLoading && !plan) {
    return (
      <div className="space-y-4">
        <div className="h-40 animate-pulse rounded-[22px] bg-ny-track" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[22px] bg-ny-track" />
          ))}
        </div>
      </div>
    );
  }

  if (!plan) return null;

  const inc = plan.income;
  const comm = plan.commitments;
  const alloc = plan.allocation;

  return (
    <div className="space-y-6">
      <NyPageHeader
        title="Monthly Plan"
        subtitle={`Plan how your ${month} income covers fixed bills, loans, savings, and your true max everyday spending.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/transactions?tab=recurring"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Manage Salary &amp; Bills
            </Link>
            <Link
              href="/analytics"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink transition-opacity hover:opacity-90"
            >
              What-If Simulator
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      {savedBanner && (
        <NyBanner tone="mint">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ny-mint-text" />
            <span>{savedBanner}</span>
          </div>
        </NyBanner>
      )}

      {/* Warnings: Pre-payday cash gap & Reality Check */}
      {(plan.cashGap.cashGapAmount > 0 || plan.realityCheck.isUnrealistic || inc.overdueSources.length > 0) && (
        <div className="space-y-3">
          {inc.overdueSources.length > 0 && (
            <NyBanner tone="pink">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-ny-pink-text" />
                  <span>
                    <strong className="text-ny-pink-text">Expected income overdue:</strong>{' '}
                    {inc.overdueSources.map((s) => `${s.name} (${format(s.pendingAmount)})`).join(', ')}.
                    Still included in your plan unless you override income below.
                  </span>
                </div>
                <NyButton
                  size="sm"
                  variant="primary"
                  disabled={loggingIncomeId === inc.overdueSources[0].id}
                  onClick={(e) => void handleRecordIncome(inc.overdueSources[0].id, e)}
                >
                  Record Received
                </NyButton>
              </div>
            </NyBanner>
          )}

          {plan.cashGap.cashGapAmount > 0 && plan.cashGap.paydayDate && (
            <NyBanner tone="pink">
              <div className="flex items-start gap-2 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ny-pink-text" />
                <div>
                  <strong className="text-ny-pink-text">Pre-payday cash gap warning:</strong>{' '}
                  {format(plan.cashGap.dueBeforePaydayTotal)} in unpaid bills &amp; loans are due before
                  your next payday ({plan.cashGap.paydayDate}), while liquid checking/cash is{' '}
                  <strong>{format(plan.cashGap.liquidCashBalance)}</strong> (shortfall of{' '}
                  <strong>{format(plan.cashGap.cashGapAmount)}</strong>).
                </div>
              </div>
            </NyBanner>
          )}

          {plan.realityCheck.isUnrealistic && (
            <NyBanner tone="neutral">
              <div className="flex items-start gap-2 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ny-text" />
                <div>
                  <strong>Reality check:</strong> Your Max Spending ({format(plan.maxSpendingMonthly)}/mo)
                  is <strong>{format(Math.abs(plan.realityCheck.deltaVsAverage))}</strong> below your{' '}
                  {plan.realityCheck.monthsSampled}-month average discretionary spend (
                  {format(plan.realityCheck.avgDiscretionary3Months)}/mo). Consider adjusting your buffer
                  or category limits.
                </div>
              </div>
            </NyBanner>
          )}
        </div>
      )}

      {/* Top KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NyStatCard
          label="Recognized Monthly Income"
          value={format(inc.recognized)}
          tone="mint"
          icon={<Wallet className="h-4 w-4 text-ny-mint-text" />}
          helpText="Income used as the baseline for your monthly plan based on your Settings recognition mode."
          sub={
            inc.mode === 'received_only'
              ? `Received Only mode · Planned: ${format(inc.expected)}`
              : `Received ${format(inc.received)} · Pending ${format(inc.pending)}`
          }
        />

        <NyStatCard
          label="Total Commitments"
          value={format(comm.totalCommitments)}
          tone="default"
          icon={<ClipboardList className="h-4 w-4 text-ny-pink-text" />}
          helpText="Fixed bills + loan minimums + savings goals + buffer + extra savings/debt."
          sub={`Bills ${format(comm.fixedBillsTotal)} · Loans ${format(comm.loansTotal)} · Save/Buf ${format(
            comm.goalsTotal + comm.bufferMinor + comm.extraSavingsMinor
          )}`}
        />

        <NyStatCard
          label="Max Spending Allowance"
          value={format(plan.maxSpendingMonthly)}
          tone={plan.maxSpendingMonthly >= 0 ? 'mint' : 'pink'}
          icon={<Sparkles className="h-4 w-4 text-ny-guava" />}
          helpText="Maximum discretionary spending allowed this month after setting aside all commitments."
          sub={`${format(plan.maxSpendingDaily)}/day · ${format(plan.maxSpendingWeekly)}/wk`}
        />

        <NyStatCard
          label="Free to Spend Left"
          value={format(plan.safeToSpend.remainingMonthly)}
          tone={plan.safeToSpend.status === 'overspent' ? 'pink' : 'mint'}
          icon={<CalendarClock className="h-4 w-4 text-ny-mint-text" />}
          helpText="Max Spending minus discretionary expenses already recorded this month."
          sub={`${format(plan.safeToSpend.remainingDaily)}/day left (${plan.safeToSpend.daysRemainingInMonth}d remaining)`}
        />
      </div>

      {/* Plan Editor + Envelope Allocation */}
      <div className="grid gap-6 lg:grid-cols-12">
        <NyCard className="lg:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-ny-text">
                Customize {month} Plan
              </h2>
              <p className="text-xs text-ny-muted">
                Override expected income for bonus/freelance months or reserve a safety buffer.
              </p>
            </div>
            <NyButton type="button" variant="outline" size="sm" onClick={handleAutoFillFromData}>
              <RotateCcw className="h-3.5 w-3.5" />
              Auto-fill Buffer
            </NyButton>
          </div>

          <form onSubmit={handleSavePlan} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label={`Expected Income Override (${currency})`}
                hint={
                  inc.plannedRecurringIncome > 0
                    ? `Leave blank to use scheduled (${format(inc.plannedRecurringIncome)})`
                    : 'Optional target monthly income'
                }
              >
                <CurrencyInput
                  size="sm"
                  currency={currency}
                  placeholder={String(fromMinor(inc.plannedRecurringIncome || inc.received || 0))}
                  value={overrideInput}
                  onChange={setOverrideInput}
                />
              </FormField>

              <FormField
                label={`Monthly Buffer (${currency})`}
                hint="Safety margin for late paychecks or surprises"
              >
                <CurrencyInput
                  size="sm"
                  currency={currency}
                  value={bufferInput}
                  onChange={setBufferInput}
                />
              </FormField>

              <FormField label={`Extra Savings (${currency})`}>
                <CurrencyInput
                  size="sm"
                  currency={currency}
                  value={extraSavingsInput}
                  onChange={setExtraSavingsInput}
                />
              </FormField>

              <FormField label={`Extra Debt Payment (${currency})`}>
                <CurrencyInput
                  size="sm"
                  currency={currency}
                  value={extraDebtInput}
                  onChange={setExtraDebtInput}
                />
              </FormField>
            </div>

            <FormField label="Plan Notes">
              <input
                type="text"
                placeholder="e.g., Holiday gifts budget, extra savings sprint"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="h-10 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
              />
            </FormField>

            <div className="flex justify-end">
              <NyButton type="submit" variant="primary" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Plan'}
              </NyButton>
            </div>
          </form>
        </NyCard>

        <NyCard className="flex flex-col justify-between lg:col-span-6">
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-base font-semibold text-ny-text">
                  Zero-Based Allocation
                </h2>
                <NyInfoTooltip
                  label="Zero-Based Allocation"
                  text="Shows how your recognized monthly income is distributed across fixed bills, discretionary category budgets, debt payments, and savings."
                />
              </div>
              <NyPill
                tone={
                  alloc.unallocatedOrDeficit === 0
                    ? 'mint'
                    : alloc.unallocatedOrDeficit > 0
                      ? 'ink'
                      : 'pink'
                }
              >
                {alloc.unallocatedOrDeficit === 0
                  ? 'Balanced (0 unallocated)'
                  : alloc.unallocatedOrDeficit > 0
                    ? `${format(alloc.unallocatedOrDeficit)} unallocated`
                    : `${format(Math.abs(alloc.unallocatedOrDeficit))} deficit`}
              </NyPill>
            </div>

            <div className="space-y-2.5 text-xs">
              {[
                { label: 'Fixed Bills', amount: alloc.fixedBills, tone: 'bg-ny-guava' },
                {
                  label: 'Discretionary Category Budgets',
                  amount: alloc.discretionaryBudgets,
                  tone: 'bg-ny-lilac',
                },
                { label: 'Loans & Extra Debt', amount: alloc.loansAndExtraDebt, tone: 'bg-ny-blush' },
                { label: 'Savings Goals & Buffer', amount: alloc.savingsAndBuffer, tone: 'bg-ny-mint' },
              ].map((row) => {
                const pct =
                  inc.recognized > 0
                    ? Math.min(100, Math.round((row.amount / inc.recognized) * 1000) / 10)
                    : 0;
                return (
                  <div key={row.label} className="rounded-[14px] border border-ny-line bg-ny-bg/60 p-2.5">
                    <div className="mb-1 flex items-center justify-between tabular-nums">
                      <span className="font-semibold text-ny-text">{row.label}</span>
                      <span className="font-bold text-ny-text">
                        {format(row.amount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-ny-track">
                      <div className={`h-full rounded-full ${row.tone}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ny-line pt-3 text-xs">
            <span className="text-ny-muted">
              Total allocated: <strong className="text-ny-text">{format(alloc.totalAllocated)}</strong> of{' '}
              <strong className="text-ny-text">{format(inc.recognized)}</strong>
            </span>
            <Link
              href="/transactions?tab=budgets"
              className="font-bold text-ny-pink-text hover:underline"
            >
              Edit Category Budgets →
            </Link>
          </div>
        </NyCard>
      </div>

      {/* Cash Loan Affordability Simulator */}
      <CashLoanSimulatorCard month={month} plan={plan} />

      {/* Income Sources + Commitments Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <NyCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ny-text">
              Scheduled Income Sources
            </h2>
            <Link
              href="/transactions?tab=recurring"
              className="text-xs font-bold text-ny-pink-text hover:underline"
            >
              Edit Schedules →
            </Link>
          </div>

          {inc.sources.length === 0 ? (
            <p className="rounded-[16px] bg-ny-bg/60 p-4 text-xs text-ny-muted">
              No recurring income scheduled yet. Add your monthly salary under{' '}
              <Link href="/transactions?tab=recurring" className="font-bold text-ny-pink-text underline">
                Bills &amp; Subscriptions
              </Link>{' '}
              so Peeko can plan from day 1.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {inc.sources.map((src) => (
                <li
                  key={src.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-bold text-ny-text">{src.name}</span>
                      {src.isPrimaryIncome && (
                        <NyPill tone="ink" className="text-[10px]">
                          Primary
                        </NyPill>
                      )}
                      <NyPill
                        tone={
                          src.status === 'received'
                            ? 'mint'
                            : src.status === 'overdue'
                              ? 'pink'
                              : 'neutral'
                        }
                        className="text-[10px]"
                      >
                        {src.status === 'received'
                          ? 'Received'
                          : src.status === 'overdue'
                            ? 'Expected overdue'
                            : src.status === 'partial'
                              ? 'Partial'
                              : 'Upcoming'}
                      </NyPill>
                    </div>
                    <div className="mt-0.5 text-[11px] tabular-nums text-ny-muted">
                      {src.occurrenceCount}x ({src.frequency}) · Received {format(src.receivedAmount)} of{' '}
                      {format(src.expectedAmount)}
                      {src.nextDueDate && src.pendingAmount > 0 ? ` · Payday ${src.nextDueDate}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-semibold tabular-nums text-ny-text">
                      {format(src.expectedAmount)}
                    </span>
                    {src.pendingAmount > 0 && (
                      <NyButton
                        size="sm"
                        variant="mint"
                        disabled={loggingIncomeId === src.id}
                        onClick={(e) => void handleRecordIncome(src.id, e)}
                      >
                        Record
                      </NyButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </NyCard>

        <NyCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ny-text">
              Fixed Bills ({format(comm.fixedBillsTotal)})
            </h2>
            <span className="text-xs tabular-nums text-ny-muted">
              Paid {format(comm.fixedBillsPaid)} · Left {format(comm.fixedBillsRemaining)}
            </span>
          </div>
          {comm.billItems.length === 0 ? (
            <p className="rounded-[16px] bg-ny-bg/60 p-4 text-xs text-ny-muted">
              No fixed bills or recurring expenses configured yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {comm.billItems.map((item) => (
                <CommitmentRow key={item.id} item={item} format={format} />
              ))}
            </ul>
          )}
        </NyCard>

        <NyCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ny-text">
              Loan Payments ({format(comm.loansTotal)})
            </h2>
            <span className="text-xs tabular-nums text-ny-muted">
              Paid {format(comm.loansPaid)} · Left {format(comm.loansRemaining)}
            </span>
          </div>
          {comm.loanItems.length === 0 ? (
            <p className="rounded-[16px] bg-ny-bg/60 p-4 text-xs text-ny-muted">
              No active loans with minimum payments this month.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {comm.loanItems.map((item) => (
                <CommitmentRow key={item.id} item={item} format={format} />
              ))}
            </ul>
          )}
        </NyCard>

        <NyCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ny-text">
              Savings Goals &amp; Reserves ({format(comm.goalsTotal + comm.bufferMinor + comm.extraSavingsMinor)})
            </h2>
            <span className="text-xs tabular-nums text-ny-muted">
              Transferred {format(comm.goalsPaid)} · Left {format(comm.goalsRemaining)}
            </span>
          </div>
          {comm.goalItems.length === 0 && comm.bufferMinor === 0 && comm.extraSavingsMinor === 0 ? (
            <p className="rounded-[16px] bg-ny-bg/60 p-4 text-xs text-ny-muted">
              No monthly savings goal contributions or extra buffer configured yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {comm.goalItems.map((item) => (
                <CommitmentRow key={item.id} item={item} format={format} />
              ))}
              {comm.bufferMinor > 0 && (
                <li className="flex items-center justify-between rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-ny-text">Monthly Safety Buffer</span>
                  <span className="font-display text-sm font-semibold tabular-nums text-ny-text">
                    {format(comm.bufferMinor)}
                  </span>
                </li>
              )}
              {comm.extraSavingsMinor > 0 && (
                <li className="flex items-center justify-between rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-ny-text">Extra Savings Allocation</span>
                  <span className="font-display text-sm font-semibold tabular-nums text-ny-text">
                    {format(comm.extraSavingsMinor)}
                  </span>
                </li>
              )}
              {comm.extraDebtMinor > 0 && (
                <li className="flex items-center justify-between rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-ny-text">Extra Debt Paydown</span>
                  <span className="font-display text-sm font-semibold tabular-nums text-ny-text">
                    {format(comm.extraDebtMinor)}
                  </span>
                </li>
              )}
            </ul>
          )}
        </NyCard>
      </div>
    </div>
  );
}
