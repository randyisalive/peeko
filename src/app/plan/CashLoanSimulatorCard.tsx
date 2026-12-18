'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2 } from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import {
  CurrencyInput,
  FormField,
  PercentInput,
  RadixSegmentedControl,
} from '@/components/form';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { NyBanner, NyButton, NyCard, NyInfoTooltip, NyPill } from '@/components/ny/ui';
import {
  calculateCashLoanQuote,
  calculateMaxAffordableCashLoan,
  evaluateCashLoanAffordability,
  type CashLoanAffordabilityPlanInput,
  type CashLoanInterestMethod,
} from '@/lib/finance/cash-loan';
import { fromMinor, toMinor } from '@/lib/finance/currency';
import type { MonthlyPlanResult } from '@/lib/finance/income-plan';

interface CashLoanSimulatorCardProps {
  month: string;
  plan: MonthlyPlanResult;
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function parseNumberInput(raw: string, fallback: number): number {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function CashLoanSimulatorCard({ month, plan }: CashLoanSimulatorCardProps) {
  const { format, currency, bumpDataVersion } = useFinance();
  const burst = useGlobalBurst();

  const [principalInput, setPrincipalInput] = useState('');
  const [annualRateInput, setAnnualRateInput] = useState('12');
  const [adminFeeInput, setAdminFeeInput] = useState('0');
  const [termInput, setTermInput] = useState('12');
  const [method, setMethod] = useState<CashLoanInterestMethod>('annuity');
  const [maxDtiInput, setMaxDtiInput] = useState('35');
  const [livingBufferInput, setLivingBufferInput] = useState('0');

  const [applying, setApplying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const principalMinor = Math.max(0, toMinor(principalInput || '0'));
  const annualRatePct = clampNumber(parseNumberInput(annualRateInput, 0), 0, 100, 0);
  const adminFeeMinor = Math.max(0, toMinor(adminFeeInput || '0'));
  const termMonths = Math.round(clampNumber(parseNumberInput(termInput, 12), 1, 60, 12));
  const maxDtiPct = clampNumber(parseNumberInput(maxDtiInput, 35), 1, 100, 35);
  const minimumLivingBufferMinor = Math.max(0, toMinor(livingBufferInput || '0'));

  const appliedInstallment = plan.planConfig.plannedLoanInstallmentMinor ?? 0;
  const appliedLoanName = plan.planConfig.plannedLoanName || 'Planned Cash Loan';
  const comm = plan.commitments;
  const inc = plan.income;

  // Evaluate against the base plan so re-simulating does not double-count an applied quote.
  const existingLoanMinimumsMinor = Math.max(0, comm.loansTotal - appliedInstallment);

  const affordabilityPlan: CashLoanAffordabilityPlanInput = useMemo(
    () => ({
      monthlyIncomeMinor: inc.recognized,
      fixedBillsMinor: comm.fixedBillsTotal,
      existingLoanMinimumsMinor,
      savingsTargetsMinor: comm.goalsTotal,
      bufferMinor: comm.bufferMinor,
      extraSavingsMinor: comm.extraSavingsMinor,
      extraDebtMinor: comm.extraDebtMinor,
      minimumLivingBufferMinor,
      maxDtiPct,
      daysRemainingInMonth: plan.safeToSpend.daysRemainingInMonth,
    }),
    [
      inc.recognized,
      comm.fixedBillsTotal,
      existingLoanMinimumsMinor,
      comm.goalsTotal,
      comm.bufferMinor,
      comm.extraSavingsMinor,
      comm.extraDebtMinor,
      minimumLivingBufferMinor,
      maxDtiPct,
      plan.safeToSpend.daysRemainingInMonth,
    ]
  );

  const quote = useMemo(
    () =>
      calculateCashLoanQuote({
        principalMinor,
        annualRatePct,
        termMonths,
        adminFeeMinor,
        method,
        startMonth: month,
      }),
    [principalMinor, annualRatePct, termMonths, adminFeeMinor, method, month]
  );

  const affordability = useMemo(
    () => evaluateCashLoanAffordability({ quote, monthlyPlan: affordabilityPlan }),
    [quote, affordabilityPlan]
  );

  const maxAffordable = useMemo(
    () =>
      calculateMaxAffordableCashLoan({
        monthlyPlan: affordabilityPlan,
        termMonths,
        annualRatePct,
        method,
        adminFeeMinor,
        maxDtiPct,
        minimumLivingBufferMinor,
      }),
    [
      affordabilityPlan,
      termMonths,
      annualRatePct,
      method,
      adminFeeMinor,
      maxDtiPct,
      minimumLivingBufferMinor,
    ]
  );

  const hasQuote = principalMinor > 0 && quote.monthlyInstallmentMinor > 0;
  const statusLabel =
    affordability.status === 'affordable'
      ? 'Affordable'
      : affordability.status === 'tight'
        ? 'Tight'
        : 'Not affordable';
  const statusTone =
    affordability.status === 'affordable'
      ? 'mint'
      : affordability.status === 'tight'
        ? 'ink'
        : 'pink';

  const bindingLabel =
    maxAffordable.bindingConstraint === 'dti'
      ? `DTI cap (${maxDtiPct}%)`
      : maxAffordable.bindingConstraint === 'cash_flow'
        ? 'Living buffer / cash flow'
        : 'No room in current plan';

  async function handleApplyToPlan() {
    setApplying(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          plannedLoanInstallmentMinor: quote.monthlyInstallmentMinor,
          plannedLoanName: `Cash Loan ${format(quote.principalMinor)} (${quote.termMonths}mo)`,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error || 'Failed to apply loan to the monthly plan');
      }
      bumpDataVersion();
      burst();
      setMessage(
        `Applied ${format(quote.monthlyInstallmentMinor)}/mo cash loan installment to your ${month} plan. Expected income is unchanged.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply loan to the monthly plan');
    } finally {
      setApplying(false);
    }
  }

  async function handleClearAppliedLoan() {
    setClearing(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          plannedLoanInstallmentMinor: 0,
          plannedLoanName: '',
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error || 'Failed to remove planned loan commitment');
      }
      bumpDataVersion();
      setMessage('Removed the planned cash loan installment from your monthly plan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove planned loan commitment');
    } finally {
      setClearing(false);
    }
  }

  async function handleCreateLoan() {
    setCreating(true);
    setMessage(null);
    setError(null);
    try {
      const startDate = `${month}-01`;
      const res = await fetch('/api/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Cash Loan ${format(quote.principalMinor)}`,
          lender: '',
          loanType: 'cash',
          originalPrincipal: quote.principalMinor,
          currentBalance: quote.principalMinor,
          apr: quote.annualRatePct,
          minimumPayment: quote.monthlyInstallmentMinor,
          dueDay: 15,
          termMonths: quote.termMonths,
          startDate,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error || 'Failed to create cash loan');
      }

      // Prevent double-counting if the same installment was reserved via Apply to Plan.
      if (appliedInstallment > 0) {
        await fetch('/api/plan', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            month,
            plannedLoanInstallmentMinor: 0,
            plannedLoanName: '',
          }),
        }).catch(() => undefined);
      }

      bumpDataVersion();
      burst();
      setMessage(
        `Cash loan created with ${format(quote.monthlyInstallmentMinor)}/mo installment. The ${format(
          quote.netCashMinor
        )} net cash is not recorded as income.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create cash loan');
    } finally {
      setCreating(false);
    }
  }

  const allocation = affordability.salaryAllocation;
  const allocationRows = [
    { label: 'Monthly Salary', amount: allocation.monthlyIncomeMinor, sign: '+' },
    { label: 'Fixed Bills', amount: -allocation.fixedBillsMinor, sign: '−' },
    { label: 'Existing Loan Minimums', amount: -allocation.existingLoansMinor, sign: '−' },
    { label: 'New Cash Loan Installment', amount: -allocation.newLoanMinor, sign: '−' },
    { label: 'Savings Goals & Buffer', amount: -allocation.savingsAndBufferMinor, sign: '−' },
  ];

  return (
    <NyCard className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator className="h-5 w-5 shrink-0 text-ny-guava" />
            <h2 className="font-display text-base font-semibold text-ny-text">
              Cash Loan Simulator
            </h2>
            <NyInfoTooltip
              label="Cash Loan Simulator"
              text="Simulates a cash loan whose principal is cash for spending and whose installments are paid from monthly salary. The loan principal is never counted as income."
            />
            {hasQuote && (
              <NyPill tone={statusTone} className="text-[10px]">
                {statusLabel}
              </NyPill>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ny-muted">
            Check whether a cash loan fits your salary. The installment becomes a debt commitment and
            lowers Max Spending; the principal is cash to spend and is never counted as income.
          </p>
        </div>
        {appliedInstallment > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <NyPill tone="ink">In {month} plan: {format(appliedInstallment)}/mo</NyPill>
            <NyButton
              size="sm"
              variant="outline"
              disabled={clearing}
              onClick={() => void handleClearAppliedLoan()}
            >
              {clearing ? 'Removing...' : 'Remove from Plan'}
            </NyButton>
          </div>
        )}
      </div>

      {appliedInstallment > 0 && (
        <div className="rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs text-ny-muted">
          Reserved in plan as <strong className="text-ny-text">{appliedLoanName}</strong>. This
          commitment is already included in Loan Payments and has reduced Max Spending.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: inputs */}
        <div className="space-y-3 lg:col-span-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={`Loan Principal (${currency})`} required>
              <CurrencyInput
                size="sm"
                currency={currency}
                placeholder="0"
                value={principalInput}
                onChange={setPrincipalInput}
                ariaLabel="Cash loan principal"
              />
            </FormField>

            <FormField label={`Admin Fee (${currency})`} hint="Deducted upfront from disbursement">
              <CurrencyInput
                size="sm"
                currency={currency}
                value={adminFeeInput}
                onChange={setAdminFeeInput}
                ariaLabel="Cash loan admin fee"
              />
            </FormField>

            <FormField label="Annual Interest Rate">
              <PercentInput
                size="sm"
                value={annualRateInput}
                onChange={setAnnualRateInput}
                ariaLabel="Annual interest rate"
              />
            </FormField>

            <FormField label="Term (months)" hint="1 to 60 months">
              <input
                type="number"
                min={1}
                max={60}
                inputMode="numeric"
                value={termInput}
                onChange={(e) => setTermInput(e.target.value)}
                className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 text-base tabular-nums text-ny-text outline-none focus:border-ny-guava sm:h-9 sm:text-xs"
                aria-label="Loan term in months"
              />
            </FormField>
          </div>

          <FormField label="Interest Method">
            <RadixSegmentedControl
              value={method}
              onValueChange={(val) => setMethod(val as CashLoanInterestMethod)}
              ariaLabel="Interest method"
              size="sm"
              fullWidth
              options={[
                { value: 'annuity', label: 'Effective / Annuity' },
                { value: 'flat', label: 'Flat' },
              ]}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Max DTI Limit" hint="Target debt-to-income ratio">
              <PercentInput
                size="sm"
                value={maxDtiInput}
                onChange={setMaxDtiInput}
                ariaLabel="Maximum debt to income ratio"
              />
            </FormField>

            <FormField
              label={`Min Living Buffer (${currency})`}
              hint="Monthly spending you want to protect"
            >
              <CurrencyInput
                size="sm"
                currency={currency}
                value={livingBufferInput}
                onChange={setLivingBufferInput}
                ariaLabel="Minimum living buffer"
              />
            </FormField>
          </div>
        </div>

        {/* Right: results */}
        <div className="space-y-4 lg:col-span-7">
          {message && (
            <NyBanner tone="mint">
              <div className="flex items-start gap-2 text-xs font-semibold">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ny-mint-text" />
                <span>{message}</span>
              </div>
            </NyBanner>
          )}
          {error && (
            <NyBanner tone="pink">
              <div className="flex items-start gap-2 text-xs font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ny-pink-text" />
                <span>{error}</span>
              </div>
            </NyBanner>
          )}

          {!hasQuote ? (
            <div className="rounded-[18px] border-2 border-dashed border-ny-field bg-ny-bg/40 p-6 text-center">
              <p className="text-xs text-ny-muted">
                Enter a loan principal to see the installment, DTI impact, Max Spending after the
                loan, and the largest safe loan for your salary.
              </p>
              {maxAffordable.maxAffordablePrincipalMinor > 0 && (
                <p className="mt-2 text-xs text-ny-muted">
                  Safe estimate for {termMonths} months:{' '}
                  <strong className="text-ny-text">
                    {format(maxAffordable.maxAffordablePrincipalMinor)}
                  </strong>{' '}
                  principal at {format(maxAffordable.maxAffordableInstallmentMinor)}/mo.
                </p>
              )}
            </div>
          ) : (
            <>
              <NyBanner
                tone={
                  affordability.status === 'affordable'
                    ? 'mint'
                    : affordability.status === 'tight'
                      ? 'neutral'
                      : 'pink'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">
                    {affordability.status === 'affordable'
                      ? 'This loan fits your monthly plan.'
                      : affordability.status === 'tight'
                        ? 'This loan fits, but leaves a tight margin.'
                        : 'This loan does not fit your monthly plan.'}
                  </span>
                  <span className="tabular-nums text-ny-muted">
                    Payoff {quote.payoffMonth ?? '—'}
                    {quote.effectiveAnnualRatePct !== null
                      ? ` · Effective APR ${quote.effectiveAnnualRatePct}%`
                      : ''}
                  </span>
                </div>
              </NyBanner>

              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Net Cash Received', value: format(quote.netCashMinor) },
                  { label: 'Monthly Installment', value: format(quote.monthlyInstallmentMinor) },
                  { label: 'Total Interest', value: format(quote.totalInterestMinor) },
                  { label: 'Total Repayment', value: format(quote.totalRepaymentMinor) },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-[16px] border border-ny-line bg-ny-bg/60 px-3 py-2.5"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wide text-ny-muted">
                      {item.label}
                    </div>
                    <div className="mt-0.5 font-display text-sm font-semibold tabular-nums text-ny-text">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-ny-muted">
                    Debt-to-Income
                  </div>
                  <div className="mt-1 font-display text-sm font-semibold tabular-nums text-ny-text">
                    {affordability.dtiBeforePct}% → {affordability.dtiAfterPct}%
                  </div>
                  <div className="text-[11px] text-ny-muted">
                    Target max {maxDtiPct}% · Hard cap 43%
                  </div>
                </div>
                <div className="rounded-[16px] border border-ny-line bg-ny-bg/60 px-3.5 py-2.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-ny-muted">
                    Max Spending After Loan
                  </div>
                  <div className="mt-1 font-display text-sm font-semibold tabular-nums text-ny-text">
                    {format(affordability.maxSpendingAfterMinor)}
                  </div>
                  <div className="text-[11px] text-ny-muted">
                    Before {format(affordability.maxSpendingBeforeMinor)} ·{' '}
                    {format(affordability.dailySafeToSpendAfterMinor)}/day safe
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[18px] border border-ny-line bg-ny-bg/40 p-3.5">
                  <h3 className="mb-2 text-xs font-bold text-ny-text">Salary Allocation</h3>
                  <ul className="space-y-1.5 text-xs tabular-nums">
                    {allocationRows.map((row) => (
                      <li key={row.label} className="flex items-center justify-between gap-3">
                        <span className="text-ny-muted">{row.label}</span>
                        <span className="font-semibold text-ny-text">
                          {row.sign === '+' ? '+' : '−'}
                          {format(Math.abs(row.amount))}
                        </span>
                      </li>
                    ))}
                    <li className="flex items-center justify-between gap-3 border-t border-ny-line pt-1.5">
                      <span className="font-bold text-ny-text">= Max Spending</span>
                      <span
                        className={`font-display text-sm font-semibold ${
                          allocation.maxSpendingAfterMinor < 0
                            ? 'text-ny-pink-text'
                            : 'text-ny-mint-text'
                        }`}
                      >
                        {format(allocation.maxSpendingAfterMinor)}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-[18px] border border-ny-line bg-ny-bg/40 p-3.5">
                  <h3 className="mb-2 text-xs font-bold text-ny-text">
                    Max Safe Loan for Your Salary
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-ny-muted">Safe installment</span>
                      <span className="font-semibold tabular-nums text-ny-text">
                        {format(maxAffordable.maxAffordableInstallmentMinor)}/mo
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-ny-muted">Safe principal ({termMonths}mo)</span>
                      <span className="font-semibold tabular-nums text-ny-text">
                        {format(maxAffordable.maxAffordablePrincipalMinor)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-ny-muted">Limited by</span>
                      <span className="font-semibold text-ny-text">{bindingLabel}</span>
                    </div>
                    {maxAffordable.maxAffordablePrincipalMinor > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPrincipalInput(String(fromMinor(maxAffordable.maxAffordablePrincipalMinor)))
                        }
                        className="mt-1 text-[11px] font-bold text-ny-pink-text hover:underline"
                      >
                        Use max safe principal
                      </button>
                    )}
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="min-w-full text-[11px] tabular-nums">
                      <thead>
                        <tr className="text-left text-[10px] uppercase tracking-wide text-ny-muted">
                          <th className="py-1 pr-2 font-bold">Term</th>
                          <th className="py-1 pr-2 font-bold">Max Principal</th>
                          <th className="py-1 pr-2 font-bold">Installment</th>
                        </tr>
                      </thead>
                      <tbody>
                        {maxAffordable.scenarioTable.map((scenario) => (
                          <tr
                            key={scenario.termMonths}
                            onClick={() => setTermInput(String(scenario.termMonths))}
                            className={`cursor-pointer transition-colors hover:bg-ny-track/60 ${
                              scenario.termMonths === termMonths ? 'font-bold text-ny-text' : 'text-ny-muted'
                            }`}
                          >
                            <td className="py-1 pr-2">
                              {scenario.termMonths}mo
                              {scenario.termMonths === termMonths ? ' ✓' : ''}
                            </td>
                            <td className="py-1 pr-2">
                              {format(scenario.maxAffordablePrincipalMinor)}
                            </td>
                            <td className="py-1 pr-2">
                              {format(scenario.maxAffordableInstallmentMinor)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {affordability.warnings.length > 0 && (
                <div className="rounded-[16px] border border-ny-blush bg-ny-pink-soft/60 p-3 text-xs text-ny-pink-text">
                  <div className="mb-1 flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Warnings
                  </div>
                  <ul className="list-disc space-y-1 pl-4">
                    {affordability.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              {quote.schedule.length > 0 && (
                <details className="rounded-[16px] border border-ny-line bg-ny-bg/40 p-3 text-xs">
                  <summary className="cursor-pointer font-bold text-ny-text">
                    View amortization schedule ({quote.schedule.length} months · total cost{' '}
                    {format(quote.totalCostOfBorrowingMinor)})
                  </summary>
                  <div className="mt-2 max-h-64 overflow-auto">
                    <table className="min-w-full text-[11px] tabular-nums">
                      <thead className="sticky top-0 bg-ny-card text-left text-[10px] uppercase text-ny-muted">
                        <tr>
                          <th className="py-1 pr-2">#</th>
                          <th className="py-1 pr-2">Month</th>
                          <th className="py-1 pr-2">Payment</th>
                          <th className="py-1 pr-2">Interest</th>
                          <th className="py-1 pr-2">Principal</th>
                          <th className="py-1">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {quote.schedule.map((row) => (
                          <tr key={row.month} className="border-t border-ny-line/60">
                            <td className="py-1 pr-2 text-ny-muted">{row.month}</td>
                            <td className="py-1 pr-2 text-ny-muted">{row.date}</td>
                            <td className="py-1 pr-2 text-ny-text">{format(row.paymentMinor)}</td>
                            <td className="py-1 pr-2 text-ny-muted">{format(row.interestMinor)}</td>
                            <td className="py-1 pr-2 text-ny-muted">{format(row.principalMinor)}</td>
                            <td className="py-1 text-ny-muted">{format(row.endingBalanceMinor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-ny-line pt-3">
                <NyButton
                  variant="primary"
                  size="sm"
                  disabled={applying || quote.neverPaysOff}
                  onClick={() => void handleApplyToPlan()}
                >
                  {applying ? 'Applying...' : 'Apply to Plan'}
                </NyButton>
                <NyButton
                  variant="mint"
                  size="sm"
                  disabled={creating || quote.neverPaysOff}
                  onClick={() => void handleCreateLoan()}
                >
                  {creating ? 'Creating...' : 'Create Loan'}
                </NyButton>
                <span className="text-[11px] text-ny-muted">
                  Create Loan adds a debt record only — it never creates an income transaction.
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </NyCard>
  );
}
