'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Archive,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  RotateCcw,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import { AnnualReviewSection } from '@/components/AnnualReviewSection';
import { useFinance } from '@/components/FinanceContext';
import { CategoryIcon, TransactionIcon } from '@/components/FinanceIcons';
import {
  AnimatedTabPanel,
  AnimatedTabs,
  MotionButton,
  StaggerContainer,
  StaggerItem,
} from '@/components/MotionPrimitives';
import { fromMinor, toMinor } from '@/lib/finance/currency';
import { simulateFinancialScenario, type ScenarioBaseline } from '@/lib/finance/scenario';
import type { CashFlowForecastResult } from '@/lib/finance/forecast';
import type { SubscriptionAnomalyReport } from '@/lib/finance/subscriptions';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import {
  CurrencyInput,
  FormField,
  PercentInput,
  RadixSegmentedControl,
  RadixSelect,
  RadixSlider,
} from '@/components/form';

interface TaxSummary {
  year: string;
  totalDeductible: number;
  count: number;
  byCategory: Array<{ category: string; total: number; count: number }>;
  transactions: Array<{
    id: number;
    date: string;
    description: string;
    amount: number;
    type: string;
    categoryName: string;
    notes: string;
  }>;
}

interface AnalyticsPayload {
  currency: string;
  month: string;
  year: string;
  forecast: CashFlowForecastResult;
  anomalies: SubscriptionAnomalyReport;
  taxSummary: TaxSummary;
  scenarioBaseline: ScenarioBaseline;
}

interface SnapshotItem {
  id: number;
  month: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  savingsRatePct: number;
  monthlyIncome: number;
  monthlyExpenses: number;
}

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${val}`;
}

function amountFromIncomePercent(monthlyIncomeMinor: number, incomePct: number): number {
  return Math.round((monthlyIncomeMinor * incomePct) / 100);
}

export default function AnalyticsPage() {
  const { month, format, currency, bumpDataVersion, activeProfileId } = useFinance();
  const [tab, setTab] = useState<'forecast' | 'annual' | 'scenario' | 'subscriptions' | 'tax'>('forecast');
  const [horizon, setHorizon] = useState<3 | 6 | 12>(6);
  const [taxYear, setTaxYear] = useState<string>(() => String(new Date().getFullYear()));
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  const [incomePct, setIncomePct] = useState(0);
  const [extraSavingsPct, setExtraSavingsPct] = useState(0);
  const [extraDebtPct, setExtraDebtPct] = useState(0);
  const [extraExpensePct, setExtraExpensePct] = useState(0);
  const [newLoanAmtInput, setNewLoanAmtInput] = useState('0');
  const [newLoanAprInput, setNewLoanAprInput] = useState('6.5');
  const [newLoanTerm, setNewLoanTerm] = useState(36);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.analytics(horizon, taxYear, month, currency),
    queryFn: () =>
      fetchJson<AnalyticsPayload>(
        `/api/analytics?months=${horizon}&year=${encodeURIComponent(taxYear)}&month=${encodeURIComponent(month)}`
      ),
    placeholderData: (previousData) =>
      previousData?.currency === currency ? previousData : undefined,
  });

  const { data: snapshotData } = useQuery({
    queryKey: queryKeys.snapshots,
    queryFn: () => fetchJson<{ snapshots: SnapshotItem[] }>('/api/snapshots'),
  });

  async function handleSaveSnapshot() {
    setSavingSnapshot(true);
    try {
      const res = await fetch('/api/snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month }),
      });
      if (res.ok) {
        bumpDataVersion();
      }
    } finally {
      setSavingSnapshot(false);
    }
  }

  const scenarioResult = useMemo(() => {
    if (!data?.scenarioBaseline) return null;
    return simulateFinancialScenario(data.scenarioBaseline, {
      incomeChangePct: incomePct,
      extraMonthlySavings: amountFromIncomePercent(data.scenarioBaseline.monthlyIncome, extraSavingsPct),
      extraMonthlyDebt: amountFromIncomePercent(data.scenarioBaseline.monthlyIncome, extraDebtPct),
      additionalMonthlyExpense: amountFromIncomePercent(data.scenarioBaseline.monthlyIncome, extraExpensePct),
      newLoanAmount: toMinor(newLoanAmtInput),
      newLoanApr: parseFloat(newLoanAprInput) || 0,
      newLoanTermMonths: newLoanTerm,
    });
  }, [
    data,
    incomePct,
    extraSavingsPct,
    extraDebtPct,
    extraExpensePct,
    newLoanAmtInput,
    newLoanAprInput,
    newLoanTerm,
  ]);

  function resetScenario() {
    setIncomePct(0);
    setExtraSavingsPct(0);
    setExtraDebtPct(0);
    setExtraExpensePct(0);
    setNewLoanAmtInput('0');
    setNewLoanAprInput('6.5');
    setNewLoanTerm(36);
  }

  const forecastChartData = (data?.forecast.points ?? []).map((p) => ({
    month: p.month,
    LiquidBalance: fromMinor(p.endingLiquidBalance),
    Income: fromMinor(p.projectedIncome),
    Outflow: fromMinor(p.projectedExpenses + p.projectedLoanPayments + p.projectedGoalContributions),
    RemainingDebt: fromMinor(p.remainingDebtBalance),
  }));

  const snapshotChartData = (snapshotData?.snapshots ?? []).map((s) => ({
    month: s.month,
    NetWorth: fromMinor(s.netWorth),
    Debt: fromMinor(s.totalLiabilities),
    SavingsRate: s.savingsRatePct,
  }));

  const scenarioChartData = scenarioResult
    ? [
        {
          metric: 'Safe-to-Spend',
          Baseline: fromMinor(scenarioResult.baseline.safeToSpendMonthly),
          Simulated: fromMinor(scenarioResult.simulated.safeToSpendMonthly),
        },
        {
          metric: 'Monthly Income',
          Baseline: fromMinor(scenarioResult.baseline.monthlyIncome),
          Simulated: fromMinor(scenarioResult.simulated.monthlyIncome),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Forecast &amp; Planning</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Look ahead at your cash, test big decisions before you make them, spot subscription price hikes, and view tax-ready items.
        </p>
      </div>

      <AnimatedTabs
        layoutId="analytics-tabs"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: 'forecast', label: 'Future Cash Forecast' },
          { key: 'annual', label: 'Year-in-Review' },
          { key: 'scenario', label: 'What-If Calculator' },
          { key: 'subscriptions', label: 'Subscriptions & Price Increases' },
          { key: 'tax', label: 'Tax & Reimbursement List' },
        ]}
      />

      {isLoading && !data && tab !== 'annual' && (
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      )}

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'annual' && <AnnualReviewSection />}
        {tab === 'forecast' && data && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 shrink-0 text-sky-500" />
                  <h2 className="text-lg font-semibold">Where Your Cash Is Headed</h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Estimates your cash over the next few months based on your regular income, bills, loans, and savings goals.
                </p>
              </div>
              <RadixSegmentedControl
                layoutId="forecast-horizon-seg"
                size="sm"
                ariaLabel="Forecast length"
                value={String(horizon)}
                onValueChange={(v) => setHorizon(Number(v) as 3 | 6 | 12)}
                options={[
                  { value: '3', label: '3 Months' },
                  { value: '6', label: '6 Months' },
                  { value: '12', label: '12 Months' },
                ]}
              />
            </div>

            {data.forecast.negativeMonthsCount > 0 && (
              <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Your available cash may dip below zero in {data.forecast.negativeMonthsCount} month(s). Try trimming extra spending or pausing a goal transfer.
              </div>
            )}

            <StaggerContainer className="grid gap-4 sm:grid-cols-3">
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Estimated Cash Left</div>
                <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                  {format(data.forecast.endingBalance)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">After {horizon} months</div>
              </StaggerItem>
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Lowest Cash Point</div>
                <div
                  className={`mt-1 break-words text-xl font-bold sm:text-2xl ${
                    data.forecast.lowestBalance < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                  }`}
                >
                  {format(data.forecast.lowestBalance)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">In {data.forecast.lowestBalanceMonth}</div>
              </StaggerItem>
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Estimated Debt Left</div>
                <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                  {format(data.forecast.points[data.forecast.points.length - 1]?.remainingDebtBalance ?? 0)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">End of {horizon} months</div>
              </StaggerItem>
            </StaggerContainer>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="h-80 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={forecastChartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} minTickGap={16} stroke="#94a3b8" />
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
                    <Bar dataKey="Income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Outflow" name="Total Going Out" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    <Area
                      type="monotone"
                      dataKey="LiquidBalance"
                      name="Available Cash"
                      stroke="#0ea5e9"
                      fill="rgba(14,165,233,0.18)"
                      strokeWidth={2.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="RemainingDebt"
                      name="Debt Left"
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3">Month</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Income</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Expenses</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Loans</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Savings Goals</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Left Over</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Cash Left</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.forecast.points.map((p) => (
                      <tr key={p.month}>
                        <td className="whitespace-nowrap px-4 py-2.5 font-medium">{p.month}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-emerald-600 dark:text-emerald-400">
                          {format(p.projectedIncome)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">{format(p.projectedExpenses)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">{format(p.projectedLoanPayments)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          {format(p.projectedGoalContributions)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold ${
                            p.netCashFlow >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {format(p.netCashFlow, { signed: true })}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-bold">
                          {format(p.endingLiquidBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Historical Net Worth, Debt & Savings Rate Snapshots */}
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">
                    Monthly Wealth, Debt &amp; Savings Rate History
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tracks real month-by-month snapshots of your total wealth, debt left, and percentage of income saved.
                  </p>
                </div>
                <MotionButton
                  type="button"
                  disabled={savingSnapshot}
                  onClick={() => void handleSaveSnapshot()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${savingSnapshot ? 'animate-spin' : ''}`} />
                  {savingSnapshot ? 'Saving...' : 'Save Snapshot Now'}
                </MotionButton>
              </div>

              {snapshotChartData.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  No historical monthly snapshots yet. Snapshots save automatically when you record transactions.
                </p>
              ) : (
                <div className="mt-4 h-72 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={snapshotChartData}
                      margin={{ top: 10, right: 8, left: -4, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} minTickGap={16} stroke="#94a3b8" />
                      <YAxis
                        yAxisId="money"
                        width={46}
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatCompactAxis}
                        stroke="#94a3b8"
                      />
                      <YAxis
                        yAxisId="pct"
                        orientation="right"
                        width={40}
                        unit="%"
                        tick={{ fontSize: 11 }}
                        stroke="#10b981"
                      />
                      <Tooltip
                        formatter={(val, name) =>
                          name === 'Savings Rate %'
                            ? `${Number(val) || 0}%`
                            : format(Math.round((Number(val) || 0) * 100))
                        }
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
                      <Area
                        yAxisId="money"
                        type="monotone"
                        dataKey="NetWorth"
                        name="Total Wealth"
                        stroke="#0ea5e9"
                        fill="rgba(14,165,233,0.18)"
                        strokeWidth={2.5}
                      />
                      <Bar
                        yAxisId="money"
                        dataKey="Debt"
                        name="Debt Balance"
                        fill="#f43f5e"
                        radius={[4, 4, 0, 0]}
                      />
                      <Line
                        yAxisId="pct"
                        type="monotone"
                        dataKey="SavingsRate"
                        name="Savings Rate %"
                        stroke="#10b981"
                        strokeWidth={2}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'scenario' && scenarioResult && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 shrink-0 text-sky-500" />
                    <h2 className="text-base font-semibold">Test Changes ({currency})</h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Test a raise or new loan. Monthly money sliders range from 0–50% of your income.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetScenario}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white sm:min-h-9"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>

              <RadixSlider
                min={-50}
                max={100}
                step={5}
                value={incomePct}
                onValueChange={setIncomePct}
                label="Monthly Income Change"
                valueLabel={incomePct > 0 ? `+${incomePct}%` : `${incomePct}%`}
                accent="sky"
              />

              <RadixSlider
                min={0}
                max={50}
                step={1}
                value={extraSavingsPct}
                onValueChange={setExtraSavingsPct}
                label="Extra Saved Each Month"
                valueLabel={`+${format(amountFromIncomePercent(data?.scenarioBaseline.monthlyIncome ?? 0, extraSavingsPct))}`}
                accent="emerald"
              />

              <RadixSlider
                min={0}
                max={50}
                step={1}
                value={extraDebtPct}
                onValueChange={setExtraDebtPct}
                label="Extra Debt Paid Each Month"
                valueLabel={`+${format(amountFromIncomePercent(data?.scenarioBaseline.monthlyIncome ?? 0, extraDebtPct))}`}
                accent="rose"
              />

              <RadixSlider
                min={0}
                max={50}
                step={1}
                value={extraExpensePct}
                onValueChange={setExtraExpensePct}
                label="New Monthly Expense"
                valueLabel={`+${format(amountFromIncomePercent(data?.scenarioBaseline.monthlyIncome ?? 0, extraExpensePct))}`}
                accent="amber"
              />

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Test a New Loan
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:items-end">
                  <FormField label="Loan Amount">
                    <CurrencyInput
                      size="sm"
                      currency={currency}
                      value={newLoanAmtInput}
                      onChange={setNewLoanAmtInput}
                    />
                  </FormField>
                  <FormField label="Interest / yr">
                    <PercentInput
                      size="sm"
                      value={newLoanAprInput}
                      onChange={setNewLoanAprInput}
                    />
                  </FormField>
                  <FormField label="Months">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={6}
                      max={360}
                      step={6}
                      value={newLoanTerm}
                      onChange={(e) => setNewLoanTerm(Number(e.target.value))}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-base tabular-nums text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                    />
                  </FormField>
                </div>
                {scenarioResult.simulated.newLoanMonthlyPayment > 0 && (
                  <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Estimated new monthly payment:{' '}
                    <span className="font-semibold">
                      {format(scenarioResult.simulated.newLoanMonthlyPayment)}/mo
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-4 lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Safe to Spend (Monthly)</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xl font-bold">
                      {format(scenarioResult.simulated.safeToSpendMonthly)}
                    </span>
                    <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                      {format(scenarioResult.deltas.safeToSpendMonthly, { signed: true })} vs now
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Now: {format(scenarioResult.baseline.safeToSpendMonthly)} · Per day:{' '}
                    {format(scenarioResult.simulated.safeToSpendDaily)}
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Debt Load (Debt vs. Income)</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xl font-bold">
                      {scenarioResult.simulated.dtiPct}%
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {scenarioResult.deltas.dtiPct > 0
                        ? `+${scenarioResult.deltas.dtiPct}%`
                        : `${scenarioResult.deltas.dtiPct}%`}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Now: {scenarioResult.baseline.dtiPct}% · Saved:{' '}
                    {scenarioResult.simulated.savingsRatePct}%
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Time Until Debt-Free</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xl font-bold">
                      {scenarioResult.simulated.debtPayoffMonths} mo
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {scenarioResult.deltas.debtPayoffMonths} mo
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Interest change:{' '}
                    {format(scenarioResult.deltas.debtTotalInterest, { signed: true })}
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Emergency Backup</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xl font-bold">
                      {scenarioResult.simulated.emergencyRunwayMonths} mo
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {scenarioResult.deltas.emergencyRunwayMonths >= 0 ? '+' : ''}
                      {scenarioResult.deltas.emergencyRunwayMonths} mo
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Now: {scenarioResult.baseline.emergencyRunwayMonths} mo
                  </div>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <h3 className="mb-3 text-sm font-semibold">Current vs. What-If</h3>
                <div className="h-60 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scenarioChartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="metric" tick={{ fontSize: 11 }} minTickGap={16} stroke="#94a3b8" />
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
                      <Bar dataKey="Baseline" name="Current" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Simulated" name="What-If" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'subscriptions' && data && (
          <div className="space-y-5">
            <StaggerContainer className="grid gap-4 sm:grid-cols-3">
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Monthly Bills &amp; Subscriptions</div>
                <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                  {format(data.anomalies.totalMonthlyRecurringCommitments)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {data.anomalies.activeRecurringCount} active bills
                </div>
              </StaggerItem>
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Price Increases Found</div>
                <div className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 sm:text-2xl">
                  {data.anomalies.priceHikes.length}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Went up 5% or more compared to before</div>
              </StaggerItem>
              <StaggerItem className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Possible Double Charges</div>
                <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400 sm:text-2xl">
                  {data.anomalies.duplicateCharges.length}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Same place and amount charged twice in one month</div>
              </StaggerItem>
            </StaggerContainer>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <h3 className="text-base font-semibold">Subscriptions That Got More Expensive</h3>
                {data.anomalies.priceHikes.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    No price increases spotted across your spending history.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {data.anomalies.priceHikes.map((h, i) => (
                      <li
                        key={i}
                        className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs dark:border-amber-900 dark:bg-amber-950/30"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span>{h.merchant}</span>
                          <span className="text-amber-700 dark:text-amber-300">
                            +{h.increasePct}% (+{format(h.increaseAmount)}/mo)
                          </span>
                        </div>
                        <div className="mt-1 text-slate-600 dark:text-slate-300">
                          Was {format(h.previousAmount)} → Now {format(h.latestAmount)} ({h.latestMonth}) ·
                          Extra cost per year:{' '}
                          <span className="font-semibold">{format(h.annualizedExtraCost)}/yr</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <h3 className="text-base font-semibold">Possible Double Charges</h3>
                {data.anomalies.duplicateCharges.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    No duplicate charges spotted.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {data.anomalies.duplicateCharges.map((d, i) => (
                      <li
                        key={i}
                        className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 text-xs dark:border-rose-900 dark:bg-rose-950/30"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span>{d.merchant}</span>
                          <span className="text-rose-600 dark:text-rose-400">
                            {d.occurrences}x × {format(d.amount)}
                          </span>
                        </div>
                        <div className="mt-1 text-slate-600 dark:text-slate-300">
                          Charged {d.occurrences} times in {d.month}.
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'tax' && data && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex min-w-0 items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">
                    {data.taxSummary.year} Tax &amp; Work Reimbursement List
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Total marked: <span className="font-bold text-emerald-600 dark:text-emerald-400">{format(data.taxSummary.totalDeductible)}</span> across{' '}
                    {data.taxSummary.count} item(s).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="w-24">
                  <RadixSelect
                    size="sm"
                    ariaLabel="Select year"
                    value={taxYear}
                    onValueChange={setTaxYear}
                    options={[0, 1, 2].map((offset) => {
                      const y = String(new Date().getFullYear() - offset);
                      return { value: y, label: y };
                    })}
                  />
                </div>
                <a
                  href={`/api/analytics/tax?year=${encodeURIComponent(taxYear)}&profileId=${activeProfileId}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </a>
                <a
                  href={`/api/analytics/tax?year=${encodeURIComponent(taxYear)}&format=zip&profileId=${activeProfileId}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Year-End Tax ZIP
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <h3 className="mb-3 text-sm font-semibold">By Category</h3>
                {data.taxSummary.byCategory.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No tax or work items marked in {taxYear}.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.taxSummary.byCategory.map((c) => (
                      <li
                        key={c.category}
                        className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <CategoryIcon name={c.category} />
                          <span className="truncate">{c.category} ({c.count})</span>
                        </span>
                        <span className="shrink-0 font-semibold">{format(c.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3">Date</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.taxSummary.transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-500 dark:text-slate-400">{t.date}</td>
                          <td className="px-4 py-2.5 font-medium">
                            <span className="flex items-center gap-1.5">
                              <TransactionIcon description={t.description} categoryName={t.categoryName} type={t.type} />
                              <span>{t.description}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <span className="flex items-center gap-1.5">
                              <CategoryIcon name={t.categoryName} />
                              {t.categoryName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                            {format(t.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatedTabPanel>
    </div>
  );
}
