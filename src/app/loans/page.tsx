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
import { Calculator, CheckCircle2, DollarSign, Paperclip, Plus, Trash2, Users, X } from 'lucide-react';
import { LenderIcon } from '@/components/FinanceIcons';
import { ReceiptVaultModal } from '@/components/ReceiptVaultModal';
import { useFinance } from '@/components/FinanceContext';
import {
  AnimatedModal,
  AnimatedProgressBar,
  MotionButton,
  StaggerContainer,
  StaggerItem,
} from '@/components/MotionPrimitives';
import { fromMinor, toMinor } from '@/lib/finance/currency';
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
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${val}`;
}

export default function LoansPage() {
  const { format, bumpDataVersion, currency } = useFinance();
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [extraByCurrency, setExtraByCurrency] = useState<Record<string, number>>({});
  const currencyCode = currency.toUpperCase();
  const extraPaymentScale = currencyCode === 'IDR' ? 1_000 : 1;
  const extraMonthlyMajor = extraByCurrency[currencyCode] ?? 250 * extraPaymentScale;

  const [addOpen, setAddOpen] = useState(false);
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

  async function handleCreateLoan(e: React.FormEvent) {
    e.preventDefault();
    const origMinor = toMinor(principal);
    const balMinor = toMinor(balance || principal);
    const minMinor = toMinor(minPay);
    if (origMinor <= 0 || !name.trim()) return;

    const res = await fetch('/api/loans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        lender: lender.trim(),
        loanType,
        originalPrincipal: origMinor,
        currentBalance: balMinor,
        apr: parseFloat(apr) || 0,
        minimumPayment: minMinor,
        dueDay: parseInt(dueDay, 10) || 15,
        termMonths: parseInt(termMonths, 10) || 36,
        startDate: new Date().toISOString().slice(0, 10),
      }),
    });
    if (res.ok) {
      setAddOpen(false);
      setName('');
      setLender('');
      setPrincipal('');
      setBalance('');
      setMinPay('');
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Loans &amp; Debt</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            See what you owe, check your monthly payment schedule, and find faster ways to get debt-free.
          </p>
        </div>
        <MotionButton
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          Add Loan / Debt
        </MotionButton>
      </div>

      {/* KPI Strip */}
      <StaggerContainer className="grid gap-4 sm:grid-cols-3">
        <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Debt Left</div>
          <div className="mt-1 break-words text-xl font-bold text-rose-600 dark:text-rose-400 sm:text-2xl">
            {format(totalDebt)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{activeLoans.length} active loan(s)</div>
        </StaggerItem>
        <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Minimum Monthly Payments</div>
          <div className="mt-1 break-words text-xl font-bold sm:text-2xl">{format(totalMinPayment)}</div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Smallest amount due each month</div>
        </StaggerItem>
        <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Interest Rate</div>
          <div className="mt-1 text-xl font-bold sm:text-2xl">{weightedApr}%</div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Average yearly rate across your loans</div>
        </StaggerItem>
      </StaggerContainer>

      {/* Loan Cards */}
      {loans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No loans added yet. Click &ldquo;Add Loan / Debt&rdquo; or load Sample Data in Settings.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {loans.map((loan) => (
            <div
              key={loan.id}
              onClick={() => setSelectedLoanId(loan.id)}
              className={`min-w-0 cursor-pointer rounded-2xl border p-4 transition sm:p-5 ${
                selectedLoan?.id === loan.id
                  ? 'border-sky-500 bg-white ring-2 ring-sky-500/20 dark:bg-slate-900'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {loan.loanType.replace('_', ' ')}
                  </span>
                  <h3 className="mt-1.5 truncate text-base font-semibold">{loan.name}</h3>
                  <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <LenderIcon name={loan.lender || loan.name} loanType={loan.loanType} />
                    <span className="truncate">{loan.lender || 'Lender'}</span>
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  {loan.apr}% / yr
                </span>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Left to Pay</div>
                  <div className="break-words text-xl font-bold">{format(loan.currentBalance)}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Min. Monthly</div>
                  <div className="text-sm font-semibold">{format(loan.minimumPayment)}</div>
                </div>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex flex-wrap justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{loan.paidOffPct}% paid off</span>
                  <span>
                    {loan.neverPaysOff
                      ? 'Payment is too low to cover interest'
                      : loan.projectedPayoffDate
                        ? `Payoff date: ${loan.projectedPayoffDate}`
                        : 'Paid off'}
                  </span>
                </div>
                <AnimatedProgressBar pct={loan.paidOffPct} colorClass="bg-sky-500" />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <MotionButton
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPayLoan(loan);
                    setPayAmount(String(fromMinor(loan.minimumPayment)));
                  }}
                  disabled={loan.currentBalance <= 0}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/70"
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
                    className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    title="Loan documents & contracts"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Docs
                  </button>
                  <button
                    type="button"
                    aria-label="Delete loan"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteLoan(loan.id);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Payoff Calculator */}
      {activeLoans.length > 0 && (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Calculator className="h-5 w-5 shrink-0 text-sky-500" />
                <h2 className="text-lg font-semibold">Pay Off Debt Faster Calculator</h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Move the slider to see how paying extra each month saves you money and gets you debt-free sooner.
              </p>
            </div>
            <div className="w-full sm:w-80">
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
            <div className="min-w-0 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Current Pace (Minimum payments only)
              </div>
              <div className="mt-2 text-xl font-bold">
                {strategyComparison.baseline.monthsToPayoff} months
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Debt-free: {strategyComparison.baseline.projectedPayoffDate ?? 'Never'} · Total interest:{' '}
                <span className="font-semibold">
                  {format(strategyComparison.baseline.totalInterestPaid)}
                </span>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Save the Most Interest
                  </span>
                  <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    Highest rate first
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                  Saves Most
                </span>
              </div>
              <div className="mt-2 text-xl font-bold">
                {strategyComparison.avalanche.monthsToPayoff} months
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Saves{' '}
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {format(strategyComparison.avalancheSavings.interestSaved)}
                </span>{' '}
                &amp; {strategyComparison.avalancheSavings.monthsSaved} mo faster
              </div>
              <div className="mt-2 break-words text-[11px] text-slate-500 dark:text-slate-400">
                Payoff order: {strategyComparison.avalanche.payoffOrder.map((p) => p.name).join(' → ')}
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-900 dark:bg-sky-950/20">
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                Quick Wins First
              </div>
              <div className="text-[11px] text-sky-700/80 dark:text-sky-300/80">
                Smallest debt first
              </div>
              <div className="mt-2 text-xl font-bold">
                {strategyComparison.snowball.monthsToPayoff} months
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Saves{' '}
                <span className="font-bold text-sky-600 dark:text-sky-400">
                  {format(strategyComparison.snowballSavings.interestSaved)}
                </span>{' '}
                &amp; {strategyComparison.snowballSavings.monthsSaved} mo faster
              </div>
              <div className="mt-2 break-words text-[11px] text-slate-500 dark:text-slate-400">
                Payoff order: {strategyComparison.snowball.payoffOrder.map((p) => p.name).join(' → ')}
              </div>
            </div>
          </div>

          <div className="mt-6 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonChartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} minTickGap={20} stroke="#94a3b8" />
                <YAxis width={46} tick={{ fontSize: 11 }} tickFormatter={formatCompactAxis} stroke="#94a3b8" />
                <Tooltip
                  formatter={(val) => format(Math.round((Number(val) || 0) * 100))}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(148,163,184,0.25)',
                    backgroundColor: 'rgba(15, 23, 42, 0.92)',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: '#f8fafc' }}
                  labelStyle={{ color: '#cbd5e1' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="Baseline"
                  name="Current Pace"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Avalanche"
                  name="Save Most Interest"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Snowball"
                  name="Quick Wins First"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Payment Schedule */}
      {selectedLoan && amortization && (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                Month-by-Month Payment Plan — {selectedLoan.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {amortization.neverPaysOff
                  ? 'Minimum payment is too low to cover monthly interest.'
                  : `${amortization.monthsToPayoff} months left · Total interest left: ${format(amortization.totalInterestRemaining)}`}
              </p>
            </div>
          </div>

          <div className="max-h-80 overflow-x-auto overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2.5">#</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Month</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Payment</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Toward Debt</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Interest Fee</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Left to Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {amortization.schedule.slice(0, 60).map((row) => (
                  <tr key={row.month}>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-500 dark:text-slate-400">{row.month}</td>
                    <td className="whitespace-nowrap px-3 py-2">{row.date}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-medium">{format(row.payment)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-600 dark:text-emerald-400">
                      {format(row.principal)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-rose-600 dark:text-rose-400">
                      {format(row.interest)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                      {format(row.endingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* IOUs & Reimbursements */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 shrink-0 text-indigo-500" />
            <div>
              <h2 className="text-lg font-semibold">IOUs &amp; Reimbursements</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track split bills or work expenses owed to you separately from your loans.
              </p>
            </div>
          </div>
          <MotionButton
            type="button"
            onClick={() => setIouOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
          >
            <Plus className="h-4 w-4" />
            Add IOU
          </MotionButton>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-emerald-50/80 p-3 dark:bg-emerald-950/40">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Owed to You</div>
            <div className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-300">
              {format(iouSummary.totalOwedToMe)}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/80 p-3 dark:bg-rose-950/40">
            <div className="text-[11px] text-rose-700 dark:text-rose-300">You Owe Others</div>
            <div className="mt-0.5 text-base font-bold text-rose-700 dark:text-rose-300">
              {format(iouSummary.totalIOwe)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Balance</div>
            <div className="mt-0.5 text-base font-bold">
              {format(iouSummary.netReimbursable, { signed: true })}
            </div>
          </div>
        </div>

        {ious.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            No IOUs tracked right now.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {ious.map((item) => {
              const remaining = Math.max(0, item.amount - item.settledAmount);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>{item.personName}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.direction === 'owed_to_me'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {item.direction === 'owed_to_me' ? 'Owes you' : 'You owe'}
                      </span>
                      {item.status === 'settled' && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          Settled
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                      {item.description}
                      {item.dueDate ? ` · Due ${item.dueDate}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-bold tabular-nums">
                      {format(item.status === 'settled' ? item.amount : remaining)}
                    </span>
                    {item.status !== 'settled' && (
                      <button
                        type="button"
                        onClick={() => void handleSettleIou(item.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Settle
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete IOU ${item.personName}`}
                      onClick={() => void handleDeleteIou(item.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add IOU Modal */}
      <AnimatedModal open={iouOpen} onClose={() => setIouOpen(false)} maxWidthClass="max-w-md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Add IOU / Reimbursement</h2>
          <button
            type="button"
            aria-label="Close IOU modal"
            onClick={() => setIouOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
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
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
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
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>
          <FormField label="Due Date (optional)">
            <DateInput value={iouDueDate} onChange={setIouDueDate} />
          </FormField>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIouOpen(false)}
              className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="min-h-10 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Save IOU
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Add Loan Modal */}
      <AnimatedModal open={addOpen} onClose={() => setAddOpen(false)}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Add Loan / Debt</h2>
          <button
            type="button"
            aria-label="Close add loan modal"
            onClick={() => setAddOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleCreateLoan} className="space-y-4">
          <FormField label="Loan Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Car Loan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Lender">
              <input
                type="text"
                placeholder="e.g., Chase Auto"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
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
              onClick={() => setAddOpen(false)}
              className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Save Loan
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
              <h2 className="truncate text-base font-semibold">Pay {payLoan.name}</h2>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setPayLoan(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <FormField label={`Payment Amount (${currency})`} required>
                <CurrencyInput
                  currency={currency}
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
                    ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
                  ]}
                />
              </FormField>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPayLoan(null)}
                  className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <MotionButton
                  type="submit"
                  className="min-h-10 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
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
