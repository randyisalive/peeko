'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calculator, CheckCircle2, DollarSign, Paperclip, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { LenderIcon } from '@/components/FinanceIcons';
import { ReceiptVaultModal } from '@/components/ReceiptVaultModal';
import { useFinance } from '@/components/FinanceContext';
import {
  AnimatedModal,
  MotionButton,
} from '@/components/MotionPrimitives';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { useTween } from '@/components/ny/useTween';
import {
  NyButton,
  NyCard,
  NyEmptyState,
  NyInfoTooltip,
  NyPageHeader,
  NyPill,
  NyProgressBar,
  NyStatCard,
} from '@/components/ny/ui';
import { fromMinor, resolveTransactionCurrency, toMinor } from '@/lib/finance/currency';
import {
  calculateAmortizationSchedule,
  compareDebtStrategies,
} from '@/lib/finance/loans';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import {
  CurrencyInput,
  DateInput,
  DayOfMonthPicker,
  FormField,
  PercentInput,
  RadixSegmentedControl,
  RadixSelect,
  RadixSlider,
} from '@/components/form';

interface LoanItem {
  id: number;
  name: string;
  lender: string;
  loanType: string;
  originalPrincipal: number;
  currentBalance: number;
  apr: number;
  minimumPayment: number;
  dueDay: number;
  termMonths: number;
  startDate: string;
  isActive: boolean;
  monthsToPayoff: number;
  totalInterestRemaining: number;
  projectedPayoffDate: string | null;
  neverPaysOff: boolean;
  paidOffPct: number;
}

interface AccountOption {
  id: number;
  name: string;
  currency?: string;
}

interface IouItem {
  id: number;
  personName: string;
  direction: 'owed_to_me' | 'i_owe';
  amount: number;
  settledAmount: number;
  description: string;
  dueDate: string | null;
  status: 'open' | 'partial' | 'settled';
}

interface IouSummaryData {
  totalOwedToMe: number;
  totalIOwe: number;
  netReimbursable: number;
  openCount: number;
}

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${Math.round(val)}`;
}

export default function LoansPage() {
  const { format, bumpDataVersion, currency } = useFinance();
  const burst = useGlobalBurst();
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [extraByCurrency, setExtraByCurrency] = useState<Record<string, number>>({});
  const currencyCode = currency.toUpperCase();
  const extraPaymentScale = currencyCode === 'IDR' ? 1_000 : 1;
  const extraMonthlyMajor = extraByCurrency[currencyCode] ?? 250 * extraPaymentScale;

  const [addOpen, setAddOpen] = useState(false);
  const [editingLoanId, setEditingLoanId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [loanType, setLoanType] = useState('personal');
  const [principal, setPrincipal] = useState('');
  const [balance, setBalance] = useState('');
  const [apr, setApr] = useState('6.5');
  const [minPay, setMinPay] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [termMonths, setTermMonths] = useState('48');

  const [payLoan, setPayLoan] = useState<LoanItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAccId, setPayAccId] = useState('');
  const [vaultLoan, setVaultLoan] = useState<LoanItem | null>(null);

  // IOUs & Reimbursements state
  const [iouOpen, setIouOpen] = useState(false);
  const [iouPerson, setIouPerson] = useState('');
  const [iouDir, setIouDir] = useState<'owed_to_me' | 'i_owe'>('owed_to_me');
  const [iouAmount, setIouAmount] = useState('');
  const [iouDesc, setIouDesc] = useState('');
  const [iouDueDate, setIouDueDate] = useState('');

  const { data: loansData } = useQuery({
    queryKey: queryKeys.loans,
    queryFn: () => fetchJson<{ loans: LoanItem[] }>('/api/loans'),
  });
  const { data: accountsData } = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => fetchJson<{ accounts: AccountOption[] }>('/api/accounts'),
  });
  const { data: iousData } = useQuery({
    queryKey: queryKeys.ious,
    queryFn: () => fetchJson<{ ious: IouItem[]; summary: IouSummaryData }>('/api/ious'),
  });

  const loans = useMemo(() => loansData?.loans ?? [], [loansData]);
  const accounts = accountsData?.accounts ?? [];
  const selectedPayAccount = accounts.find((a) => String(a.id) === payAccId);
  const payCurrency = resolveTransactionCurrency({
    accountCurrency: selectedPayAccount?.currency,
    workspaceCurrency: currency,
  });
  const ious = iousData?.ious ?? [];
  const iouSummary = iousData?.summary ?? {
    totalOwedToMe: 0,
    totalIOwe: 0,
    netReimbursable: 0,
    openCount: 0,
  };

  const activeLoans = useMemo(() => loans.filter((l) => l.currentBalance > 0), [loans]);

  const totalDebt = activeLoans.reduce((s, l) => s + l.currentBalance, 0);
  const totalMinPayment = activeLoans.reduce((s, l) => s + l.minimumPayment, 0);
  const weightedApr =
    totalDebt > 0
      ? Math.round(
          (activeLoans.reduce((s, l) => s + l.currentBalance * l.apr, 0) / totalDebt) * 100
        ) / 100
      : 0;

  const tweenDebt = useTween(totalDebt);
  const tweenMinPay = useTween(totalMinPayment);
  const tweenApr = useTween(weightedApr);

  const selectedLoan =
    loans.find((l) => l.id === selectedLoanId) || loans[0] || null;
  const amortization = useMemo(() => {
    if (!selectedLoan) return null;
    return calculateAmortizationSchedule({
      currentBalance: selectedLoan.currentBalance,
      apr: selectedLoan.apr,
      minimumPayment: selectedLoan.minimumPayment,
    });
  }, [selectedLoan]);

  const strategyComparison = useMemo(() => {
    return compareDebtStrategies(activeLoans, toMinor(extraMonthlyMajor));
  }, [activeLoans, extraMonthlyMajor]);

  const comparisonChartData = useMemo(() => {
    const maxLen = Math.max(
      strategyComparison.baseline.timeline.length,
      strategyComparison.avalanche.timeline.length,
      strategyComparison.snowball.timeline.length
    );
    const rows = [];
    const step = maxLen > 36 ? Math.ceil(maxLen / 36) : 1;
    for (let i = 0; i < maxLen; i += step) {
      const b = strategyComparison.baseline.timeline[i];
      const a = strategyComparison.avalanche.timeline[i];
      const s = strategyComparison.snowball.timeline[i];
      rows.push({
        month: b?.date || a?.date || s?.date || `M${i}`,
        Baseline: b ? fromMinor(b.totalRemainingBalance) : 0,
        Avalanche: a ? fromMinor(a.totalRemainingBalance) : 0,
        Snowball: s ? fromMinor(s.totalRemainingBalance) : 0,
      });
    }
    return rows;
  }, [strategyComparison]);

  function resetLoanForm() {
    setName('');
    setLender('');
    setLoanType('personal');
    setPrincipal('');
    setBalance('');
    setApr('6.5');
    setMinPay('');
    setDueDay('15');
    setTermMonths('48');
  }

  function openAddLoanModal() {
    setEditingLoanId(null);
    resetLoanForm();
    setAddOpen(true);
  }

  function openEditLoanModal(loan: LoanItem) {
    setEditingLoanId(loan.id);
    setName(loan.name);
    setLender(loan.lender || '');
    setLoanType(loan.loanType || 'personal');
    setPrincipal(String(fromMinor(loan.originalPrincipal)));
    setBalance(String(fromMinor(loan.currentBalance)));
    setApr(String(loan.apr));
    setMinPay(String(fromMinor(loan.minimumPayment)));
    setDueDay(String(loan.dueDay || 15));
    setTermMonths(String(loan.termMonths || 48));
    setAddOpen(true);
  }

  function closeLoanModal() {
    setAddOpen(false);
    setEditingLoanId(null);
    resetLoanForm();
  }

  async function handleSaveLoan(e: React.FormEvent) {
    e.preventDefault();
    const origMinor = toMinor(principal);
    const balMinor = balance.trim() !== '' ? toMinor(balance) : origMinor;
    const minMinor = toMinor(minPay);
    if (origMinor <= 0 || !name.trim()) return;

    const payload: Record<string, unknown> = {
      name: name.trim(),
      lender: lender.trim(),
      loanType,
      originalPrincipal: origMinor,
      currentBalance: balMinor,
      apr: parseFloat(apr) || 0,
      minimumPayment: minMinor,
      dueDay: parseInt(dueDay, 10) || 15,
      termMonths: parseInt(termMonths, 10) || 36,
    };

    const url = editingLoanId !== null ? `/api/loans/${editingLoanId}` : '/api/loans';
    const method = editingLoanId !== null ? 'PATCH' : 'POST';
    if (editingLoanId === null) {
      payload.startDate = new Date().toISOString().slice(0, 10);
    }

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      closeLoanModal();
      bumpDataVersion();
    }
  }

  async function handleDeleteLoan(id: number) {
    await fetch(`/api/loans/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payLoan) return;
    const minor = toMinor(payAmount);
    if (minor <= 0) return;

    const res = await fetch(`/api/loans/${payLoan.id}/payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: minor,
        date: payDate,
        accountId: payAccId ? parseInt(payAccId, 10) : null,
      }),
    });
    if (res.ok) {
      setPayLoan(null);
      bumpDataVersion();
    }
  }

  async function handleCreateIou(e: React.FormEvent) {
    e.preventDefault();
    const minor = toMinor(iouAmount);
    if (minor <= 0 || !iouPerson.trim() || !iouDesc.trim()) return;
    const res = await fetch('/api/ious', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personName: iouPerson.trim(),
        direction: iouDir,
        amount: minor,
        description: iouDesc.trim(),
        dueDate: iouDueDate || null,
      }),
    });
    if (res.ok) {
      setIouOpen(false);
      setIouPerson('');
      setIouAmount('');
      setIouDesc('');
      setIouDueDate('');
      bumpDataVersion();
    }
  }

  async function handleSettleIou(id: number) {
    await fetch(`/api/ious/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markSettled: true }),
    });
    bumpDataVersion();
  }

  async function handleDeleteIou(id: number) {
    await fetch(`/api/ious/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  return (
    <div className="space-y-6">
      <NyPageHeader
        title="Loans & Debt"
        subtitle="See what you owe, check your monthly payment schedule, and find faster ways to get debt-free."
        actions={
          <NyButton variant="primary" size="sm" onClick={openAddLoanModal}>
            <Plus className="h-4 w-4" />
            Add Loan / Debt
          </NyButton>
        }
      />

      {/* KPI Strip */}
      <div className="ny-stagger grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <NyStatCard
          label="Total Debt Left"
          value={format(Math.round(tweenDebt))}
          tone="pink"
          helpText="Sum of all remaining principal balances across your active loans and financed debts."
          sub={`${activeLoans.length} active loan(s)`}
        />
        <NyStatCard
          label="Minimum Monthly Payments"
          value={format(Math.round(tweenMinPay))}
          helpText="Combined minimum amount required each month across active loans to stay current."
          sub="Smallest amount due each month"
        />
        <NyStatCard
          label="Average Interest Rate"
          value={`${Math.round(tweenApr * 100) / 100}%`}
          helpText="Balance-weighted average annual percentage rate (APR) across your active loans."
          sub="Average yearly rate across your loans"
        />
      </div>

      {/* Loan Cards */}
      {loans.length === 0 ? (
        <NyEmptyState
          perchedMascot
          title="No loans tracked"
          description='No loans added yet. Click "Add Loan / Debt" or load Sample Data in Settings.'
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {loans.map((loan) => {
            const selected = selectedLoan?.id === loan.id;
            return (
              <div
                key={loan.id}
                onClick={() => setSelectedLoanId(loan.id)}
                className={`ny-lift min-w-0 cursor-pointer rounded-[22px] border bg-ny-card p-5 transition-colors ${
                  selected
                    ? 'border-ny-guava ring-2 ring-ny-guava/25'
                    : 'border-ny-line hover:border-ny-ink/40 dark:hover:border-ny-lilac/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                      {loan.loanType.replace('_', ' ')}
                    </span>
                    <h3 className="mt-1.5 truncate font-display text-base font-semibold text-ny-text">
                      {loan.name}
                    </h3>
                    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ny-muted">
                      <LenderIcon name={loan.lender || loan.name} loanType={loan.loanType} />
                      <span className="truncate">{loan.lender || 'Lender'}</span>
                    </p>
                  </div>
                  <NyPill tone="pink" className="shrink-0">
                    {loan.apr}% / yr
                  </NyPill>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ny-muted">Left to Pay</div>
                    <div className="break-words font-display text-xl font-semibold tabular-nums text-ny-text">
                      {format(loan.currentBalance)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-medium text-ny-muted">Min. Monthly</div>
                    <div className="font-display text-sm font-semibold tabular-nums text-ny-text">
                      {format(loan.minimumPayment)}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 flex flex-wrap justify-between gap-1 text-[11px] font-medium text-ny-muted">
                    <span>{loan.paidOffPct}% paid off</span>
                    <span>
                      {loan.neverPaysOff
                        ? 'Payment is too low to cover interest'
                        : loan.projectedPayoffDate
                          ? `Payoff date: ${loan.projectedPayoffDate}`
                          : 'Paid off'}
                    </span>
                  </div>
                  <NyProgressBar pct={loan.paidOffPct} fillTone="mint" />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-ny-line pt-3">
                  <MotionButton
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPayLoan(loan);
                      setPayAmount(String(fromMinor(loan.minimumPayment)));
                      setPayAccId('');
                    }}
                    disabled={loan.currentBalance <= 0}
                    className="ny-press inline-flex min-h-10 items-center gap-1 rounded-full bg-ny-mint-soft px-3.5 py-1.5 text-xs font-bold text-ny-mint-text hover:bg-ny-mint hover:text-ny-ink disabled:opacity-40"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    Record Payment
                  </MotionButton>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Documents for ${loan.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setVaultLoan(loan);
                      }}
                      className="inline-flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
                      title="Loan documents & contracts"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Docs
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${loan.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditLoanModal(loan);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
                      title="Edit loan"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete loan"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteLoan(loan.id);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Payoff Calculator */}
      {activeLoans.length > 0 && (
        <NyCard className="sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-ny-pink-soft text-ny-pink-text">
                  <Calculator className="h-4 w-4" />
                </div>
                <h2 className="font-display text-lg font-semibold text-ny-text">
                  Pay Off Debt Faster Calculator
                </h2>
                <NyInfoTooltip
                  label="Pay Off Debt Faster Calculator"
                  text="Simulates how adding extra monthly payments reduces total interest paid and shortens your debt-free date under Avalanche vs. Snowball strategies."
                />
              </div>
              <p className="mt-1 text-xs text-ny-muted">
                Move the slider to see how paying extra each month saves you money and gets you debt-free sooner.
              </p>
            </div>
            <div className="w-full sm:w-[390px] shrink-0">
              <RadixSlider
                min={0}
                max={2_000 * extraPaymentScale}
                step={25 * extraPaymentScale}
                value={extraMonthlyMajor}
                onValueChange={(value) =>
                  setExtraByCurrency((previous) => ({ ...previous, [currencyCode]: value }))
                }
                label="Extra Paid Per Month"
                valueLabel={`+${format(toMinor(extraMonthlyMajor))} / mo`}
                accent="sky"
                presets={[0, 100, 250, 500].map((amount) => {
                  const value = amount * extraPaymentScale;
                  return { label: `+${format(toMinor(value), { compact: true })}`, value };
                })}
              />
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="min-w-0 rounded-[18px] border border-ny-line bg-ny-bg/60 p-4">
              <div className="text-xs font-bold tracking-wider text-ny-muted uppercase">
                Current Pace (Minimum payments only)
              </div>
              <div className="mt-2 font-display text-xl font-semibold tabular-nums text-ny-text">
                {strategyComparison.baseline.monthsToPayoff}{' '}
                {strategyComparison.baseline.monthsToPayoff === 1 ? 'month' : 'months'}
              </div>
              <div className="mt-1 text-xs tabular-nums text-ny-muted">
                Debt-free: {strategyComparison.baseline.projectedPayoffDate ?? 'Never'} · Total interest:{' '}
                <span className="font-bold text-ny-text">
                  {format(strategyComparison.baseline.totalInterestPaid)}
                </span>
              </div>
            </div>

            <div className="min-w-0 rounded-[18px] border border-ny-mint bg-ny-mint-soft p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold tracking-wider text-ny-mint-text uppercase">
                    Save the Most Interest
                  </span>
                  <div className="text-[11px] font-medium text-ny-mint-text/85">
                    Highest rate first
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-ny-mint px-2.5 py-0.5 text-[10px] font-bold text-ny-ink">
                  Saves Most
                </span>
              </div>
              <div className="mt-2 font-display text-xl font-semibold tabular-nums text-ny-text">
                {strategyComparison.avalanche.monthsToPayoff}{' '}
                {strategyComparison.avalanche.monthsToPayoff === 1 ? 'month' : 'months'}
              </div>
              <div className="mt-1 text-xs tabular-nums text-ny-text">
                Saves{' '}
                <span className="font-bold text-ny-mint-text">
                  {format(strategyComparison.avalancheSavings.interestSaved)}
                </span>{' '}
                &amp; {strategyComparison.avalancheSavings.monthsSaved} mo faster
              </div>
              <div className="mt-2 break-words text-[11px] text-ny-muted">
                Payoff order: {strategyComparison.avalanche.payoffOrder.map((p) => p.name).join(' → ')}
              </div>
            </div>

            <div className="min-w-0 rounded-[18px] border border-ny-blush bg-ny-pink-soft/50 p-4">
              <div className="text-xs font-bold tracking-wider text-ny-pink-text uppercase">
                Quick Wins First
              </div>
              <div className="text-[11px] font-medium text-ny-pink-text/85">
                Smallest debt first
              </div>
              <div className="mt-2 font-display text-xl font-semibold tabular-nums text-ny-text">
                {strategyComparison.snowball.monthsToPayoff}{' '}
                {strategyComparison.snowball.monthsToPayoff === 1 ? 'month' : 'months'}
              </div>
              <div className="mt-1 text-xs tabular-nums text-ny-text">
                Saves{' '}
                <span className="font-bold text-ny-pink-text">
                  {format(strategyComparison.snowballSavings.interestSaved)}
                </span>{' '}
                &amp; {strategyComparison.snowballSavings.monthsSaved} mo faster
              </div>
              <div className="mt-2 break-words text-[11px] text-ny-muted">
                Payoff order: {strategyComparison.snowball.payoffOrder.map((p) => p.name).join(' → ')}
              </div>
            </div>
          </div>

          <div className="mt-6 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
                <XAxis
                  dataKey="month"
                  padding={{ left: 0, right: 0 }}
                  tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
                  minTickGap={20}
                  stroke="var(--ny-muted)"
                />
                <YAxis width={54} tick={{ fontSize: 11, fill: 'var(--ny-muted)' }} tickFormatter={formatCompactAxis} stroke="var(--ny-muted)" />
                <Tooltip
                  formatter={(val) => format(Math.round((Number(val) || 0) * 100))}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid var(--ny-line)',
                    backgroundColor: 'var(--ny-card)',
                    color: 'var(--ny-text)',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: 'var(--ny-text)' }}
                  labelStyle={{ color: 'var(--ny-muted)' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="Baseline"
                  name="Current Pace"
                  stroke="var(--ny-lilac)"
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="Avalanche"
                  name="Save Most Interest"
                  stroke="var(--ny-mint)"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="Snowball"
                  name="Quick Wins First"
                  stroke="var(--ny-guava)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </NyCard>
      )}

      {/* Payment Schedule */}
      {selectedLoan && amortization && (
        <NyCard className="sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ny-text">
                Month-by-Month Payment Plan — {selectedLoan.name}
              </h2>
              <p className="text-xs text-ny-muted">
                {amortization.neverPaysOff
                  ? 'Minimum payment is too low to cover monthly interest.'
                  : `${amortization.monthsToPayoff} months left · Total interest left: ${format(amortization.totalInterestRemaining)}`}
              </p>
            </div>
          </div>

          <div className="max-h-80 overflow-x-auto overflow-y-auto rounded-[16px] border border-ny-line">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-ny-bg font-bold text-ny-muted">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2.5">#</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Month</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Payment</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Toward Debt</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Interest Fee</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Left to Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ny-line">
                {amortization.schedule.slice(0, 60).map((row) => (
                  <tr key={row.month} className="hover:bg-ny-bg/60">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-ny-muted">{row.month}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-ny-text">{row.date}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ny-text">{format(row.payment)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ny-mint-text">
                      {format(row.principal)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ny-pink-text">
                      {format(row.interest)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-ny-text">
                      {format(row.endingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NyCard>
      )}

      {/* IOUs & Reimbursements */}
      <NyCard className="sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-ny-text">IOUs &amp; Reimbursements</h2>
              <p className="text-xs text-ny-muted">
                Track split bills or work expenses owed to you separately from your loans.
              </p>
            </div>
          </div>
          <MotionButton
            type="button"
            onClick={() => setIouOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            <Plus className="h-4 w-4" />
            Add IOU
          </MotionButton>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-[16px] bg-ny-mint-soft p-3.5">
            <div className="text-[11px] font-bold text-ny-mint-text">Owed to You</div>
            <div className="mt-0.5 font-display text-base font-semibold tabular-nums text-ny-mint-text">
              {format(iouSummary.totalOwedToMe)}
            </div>
          </div>
          <div className="rounded-[16px] bg-ny-pink-soft p-3.5">
            <div className="text-[11px] font-bold text-ny-pink-text">You Owe Others</div>
            <div className="mt-0.5 font-display text-base font-semibold tabular-nums text-ny-pink-text">
              {format(iouSummary.totalIOwe)}
            </div>
          </div>
          <div className="rounded-[16px] bg-ny-bg/60 p-3.5">
            <div className="text-[11px] font-bold text-ny-muted">Net Balance</div>
            <div className="mt-0.5 font-display text-base font-semibold tabular-nums text-ny-text">
              {format(iouSummary.netReimbursable, { signed: true })}
            </div>
          </div>
        </div>

        {ious.length === 0 ? (
          <p className="mt-4 text-xs text-ny-muted">
            No IOUs tracked right now.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {ious.map((item) => {
              const remaining = Math.max(0, item.amount - item.settledAmount);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-bold text-ny-text">
                      <span>{item.personName}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          item.direction === 'owed_to_me'
                            ? 'bg-ny-mint-soft text-ny-mint-text'
                            : 'bg-ny-pink-soft text-ny-pink-text'
                        }`}
                      >
                        {item.direction === 'owed_to_me' ? 'Owes you' : 'You owe'}
                      </span>
                      {item.status === 'settled' && (
                        <span className="rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold text-ny-muted">
                          Settled
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-ny-muted">
                      {item.description}
                      {item.dueDate ? ` · Due ${item.dueDate}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-display text-sm font-semibold tabular-nums text-ny-text">
                      {format(item.status === 'settled' ? item.amount : remaining)}
                    </span>
                    {item.status !== 'settled' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          burst(e);
                          void handleSettleIou(item.id);
                        }}
                        className="ny-press inline-flex min-h-10 items-center gap-1 rounded-full bg-ny-mint px-3 py-1 text-[11px] font-bold text-ny-ink"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Settle
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete IOU ${item.personName}`}
                      onClick={() => void handleDeleteIou(item.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </NyCard>

      {/* Add IOU Modal */}
      <AnimatedModal open={iouOpen} onClose={() => setIouOpen(false)} maxWidthClass="max-w-md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">Add IOU / Reimbursement</h2>
          <button
            type="button"
            aria-label="Close IOU modal"
            onClick={() => setIouOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleCreateIou} className="space-y-4">
          <RadixSegmentedControl
            layoutId="iou-dir-seg"
            fullWidth
            value={iouDir}
            onValueChange={setIouDir}
            options={[
              { value: 'owed_to_me', label: 'Owed to Me' },
              { value: 'i_owe', label: 'I Owe Someone' },
            ]}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Person or Work" required>
              <input
                type="text"
                required
                placeholder="e.g., Alex, Employer"
                value={iouPerson}
                onChange={(e) => setIouPerson(e.target.value)}
                className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
              />
            </FormField>
            <FormField label={`Amount (${currency})`} required>
              <CurrencyInput
                currency={currency}
                required
                value={iouAmount}
                onChange={setIouAmount}
              />
            </FormField>
          </div>
          <FormField label="What is it for?" required>
            <input
              type="text"
              required
              placeholder="e.g., Concert tickets, travel reimbursement"
              value={iouDesc}
              onChange={(e) => setIouDesc(e.target.value)}
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <FormField label="Due Date (optional)">
            <DateInput value={iouDueDate} onChange={setIouDueDate} />
          </FormField>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIouOpen(false)}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              Save IOU
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Add / Edit Loan Modal */}
      <AnimatedModal open={addOpen} onClose={closeLoanModal}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">
            {editingLoanId !== null ? 'Edit Loan / Debt' : 'Add Loan / Debt'}
          </h2>
          <button
            type="button"
            aria-label={editingLoanId !== null ? 'Close edit loan modal' : 'Close add loan modal'}
            onClick={closeLoanModal}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSaveLoan} className="space-y-4">
          <FormField label="Loan Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Car Loan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Lender">
              <input
                type="text"
                placeholder="e.g., Chase Auto"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
              />
            </FormField>
            <FormField label="Loan Type">
              <RadixSelect
                value={loanType}
                onValueChange={setLoanType}
                options={[
                  { value: 'personal', label: 'Personal' },
                  { value: 'auto', label: 'Auto' },
                  { value: 'mortgage', label: 'Mortgage' },
                  { value: 'student', label: 'Student' },
                  { value: 'credit_card', label: 'Credit Card' },
                  { value: 'informal', label: 'Informal' },
                ]}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label={`Starting Loan Amount (${currency})`} required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={principal}
                onChange={setPrincipal}
              />
            </FormField>
            <FormField label={`Amount Left to Pay (${currency})`} required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={balance}
                onChange={setBalance}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <FormField label="Interest Rate / yr" required>
              <PercentInput required placeholder="6.5" value={apr} onChange={setApr} />
            </FormField>
            <FormField label="Min. Monthly Payment" required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={minPay}
                onChange={setMinPay}
              />
            </FormField>
            <FormField label="Due Day">
              <DayOfMonthPicker value={dueDay} onChange={setDueDay} placeholder="Pick day" compact />
            </FormField>
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeLoanModal}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              {editingLoanId !== null ? 'Update Loan' : 'Save Loan'}
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Record Payment Modal */}
      <AnimatedModal
        open={Boolean(payLoan)}
        onClose={() => setPayLoan(null)}
        maxWidthClass="max-w-sm"
      >
        {payLoan && (
          <>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="truncate font-display text-base font-semibold text-ny-text">
                Pay {payLoan.name}
              </h2>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setPayLoan(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <FormField label={`Payment Amount (${payCurrency})`} required>
                <CurrencyInput
                  currency={payCurrency}
                  required
                  value={payAmount}
                  onChange={setPayAmount}
                />
              </FormField>
              <FormField label="Payment Date" required>
                <DateInput required value={payDate} onChange={setPayDate} />
              </FormField>
              <FormField label="Pay from Account (optional)">
                <RadixSelect
                  value={payAccId}
                  onValueChange={setPayAccId}
                  placeholder="Optional"
                  options={[
                    { value: '', label: 'None (optional)' },
                    ...accounts.map((a) => ({
                      value: String(a.id),
                      label: a.name,
                      badge: (a.currency || currency).toUpperCase(),
                    })),
                  ]}
                />
              </FormField>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPayLoan(null)}
                  className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
                >
                  Cancel
                </button>
                <MotionButton
                  type="submit"
                  onClick={(e) => burst(e)}
                  className="ny-press min-h-10 rounded-full bg-ny-mint px-5 py-2 text-xs font-bold text-ny-ink"
                >
                  Confirm Payment
                </MotionButton>
              </div>
            </form>
          </>
        )}
      </AnimatedModal>

      <ReceiptVaultModal
        open={Boolean(vaultLoan)}
        onClose={() => setVaultLoan(null)}
        loanId={vaultLoan?.id ?? null}
        title={vaultLoan ? `Documents: ${vaultLoan.name}` : undefined}
      />
    </div>
  );
}
