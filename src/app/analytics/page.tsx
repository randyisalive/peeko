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
} from '@/components/MotionPrimitives';
import { useTween } from '@/components/ny/useTween';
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
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${Math.round(val)}`;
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

  const endingBalanceTarget = data?.forecast.endingBalance ?? 0;
  const lowestBalanceTarget = data?.forecast.lowestBalance ?? 0;
  const remainingDebtTarget =
    data?.forecast.points[data.forecast.points.length - 1]?.remainingDebtBalance ?? 0;
  const tweenedEndingBalance = useTween(endingBalanceTarget);
  const tweenedLowestBalance = useTween(lowestBalanceTarget);
  const tweenedRemainingDebt = useTween(remainingDebtTarget);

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
      <NyPageHeader
        title="Forecast & Planning"
        subtitle="Look ahead at your cash, test big decisions before you make them, spot subscription price hikes, and view tax-ready items."
      />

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
        <div className="h-64 animate-pulse rounded-[22px] border border-ny-line bg-ny-card/70" />
      )}

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'annual' && <AnnualReviewSection />}
        {tab === 'forecast' && data && (
          <div className="space-y-5">
            <NyCard className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <TrendingUp className="h-5 w-5 shrink-0 text-ny-guava" />
                  <h2 className="font-display text-lg font-semibold text-ny-text">Where Your Cash Is Headed</h2>
                  <NyInfoTooltip
                    label="Where Your Cash Is Headed"
                    text="Projects your available cash and remaining debt month by month using recurring bills, scheduled income, loans, and goal transfers."
                  />
                </div>
                <p className="text-xs text-ny-muted">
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
            </NyCard>

            {data.forecast.negativeMonthsCount > 0 && (
              <NyBanner tone="pink">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-ny-pink-text" />
                  <span>
                    Your available cash may dip below zero in {data.forecast.negativeMonthsCount} month(s). Try trimming extra spending or pausing a goal transfer.
                  </span>
                </div>
              </NyBanner>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <NyStatCard
                label="Estimated Cash Left"
                value={format(tweenedEndingBalance)}
                helpText="Projected liquid cash balance remaining at the end of your selected forecast horizon."
                sub={`After ${horizon} months`}
              />
              <NyStatCard
                label="Lowest Cash Point"
                value={format(tweenedLowestBalance)}
                helpText="The tightest projected month in this window so you can spot cash-flow dips early."
                sub={`In ${data.forecast.lowestBalanceMonth}`}
                tone={data.forecast.lowestBalance < 0 ? 'pink' : 'default'}
              />
              <NyStatCard
                label="Estimated Debt Left"
                value={format(tweenedRemainingDebt)}
                helpText="Remaining loan principal after applying scheduled minimum monthly payments over this period."
                sub={`End of ${horizon} months`}
              />
            </div>

            <NyCard>
              <div className="h-80 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={forecastChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
                    <XAxis
                      dataKey="month"
                      scale="point"
                      padding={{ left: 18, right: 18 }}
                      tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
                      minTickGap={16}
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
                    <Bar dataKey="Income" name="Income" fill="var(--ny-mint)" barSize={14} radius={[8, 8, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Outflow" name="Total Going Out" fill="var(--ny-guava)" barSize={14} radius={[8, 8, 0, 0]} isAnimationActive={false} />
                    <Area
                      type="monotone"
                      dataKey="LiquidBalance"
                      name="Available Cash"
                      baseValue="dataMin"
                      stroke="var(--ny-text)"
                      fill="var(--ny-mint)"
                      fillOpacity={0.16}
                      strokeWidth={2.5}
                      isAnimationActive={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="RemainingDebt"
                      name="Debt Left"
                      stroke="var(--ny-lilac)"
                      strokeDasharray="4 4"
                      dot={false}
                      isAnimationActive={false}
                      connectNulls
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </NyCard>

            <div className="ny-rise min-w-0 overflow-hidden rounded-[22px] border border-ny-line bg-ny-card shadow-(--ny-shadow-card)">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-ny-line bg-ny-bg/70 font-semibold text-ny-muted">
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
                  <tbody className="divide-y divide-ny-line">
                    {data.forecast.points.map((p) => (
                      <tr key={p.month} className="transition-colors hover:bg-ny-bg/40">
                        <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-ny-text">{p.month}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ny-mint-text">
                          {format(p.projectedIncome)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ny-text">
                          {format(p.projectedExpenses)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ny-text">
                          {format(p.projectedLoanPayments)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ny-text">
                          {format(p.projectedGoalContributions)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums ${
                            p.netCashFlow >= 0 ? 'text-ny-mint-text' : 'text-ny-pink-text'
                          }`}
                        >
                          {format(p.netCashFlow, { signed: true })}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-bold tabular-nums text-ny-text">
                          {format(p.endingLiquidBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Historical Net Worth, Debt & Savings Rate Snapshots */}
            <NyCard>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-base font-semibold text-ny-text">
                      Monthly Wealth, Debt &amp; Savings Rate History
                    </h3>
                    <NyInfoTooltip
                      label="Monthly Wealth, Debt & Savings Rate History"
                      text="Compares recorded monthly net worth, remaining debt balance, and the percentage of income you saved each month."
                    />
                  </div>
                  <p className="text-xs text-ny-muted">
                    Tracks real month-by-month snapshots of your total wealth, debt left, and percentage of income saved.
                  </p>
                </div>
                <NyButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingSnapshot}
                  onClick={() => void handleSaveSnapshot()}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${savingSnapshot ? 'animate-spin' : ''}`} />
                  {savingSnapshot ? 'Saving...' : 'Save Snapshot Now'}
                </NyButton>
              </div>

              {snapshotChartData.length === 0 ? (
                <p className="mt-4 text-xs text-ny-muted">
                  No historical monthly snapshots yet. Snapshots save automatically when you record transactions.
                </p>
              ) : (
                <div className="mt-4 h-72 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={snapshotChartData}
                      margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
                      <XAxis
                        dataKey="month"
                        scale="point"
                        padding={{ left: 16, right: 16 }}
                        tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
                        minTickGap={16}
                        stroke="var(--ny-muted)"
                      />
                      <YAxis
                        yAxisId="money"
                        width={54}
                        tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
                        tickFormatter={formatCompactAxis}
                        stroke="var(--ny-muted)"
                      />
                      <YAxis
                        yAxisId="pct"
                        orientation="right"
                        width={40}
                        unit="%"
                        tick={{ fontSize: 11, fill: 'var(--ny-mint-text)' }}
                        stroke="var(--ny-mint-text)"
                      />
                      <Tooltip
                        formatter={(val, name) =>
                          name === 'Savings Rate %'
                            ? `${Number(val) || 0}%`
                            : format(Math.round((Number(val) || 0) * 100))
                        }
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
                      <Area
                        yAxisId="money"
                        type="monotone"
                        dataKey="NetWorth"
                        name="Total Wealth"
                        baseValue="dataMin"
                        stroke="var(--ny-guava)"
                        fill="var(--ny-guava)"
                        fillOpacity={0.14}
                        strokeWidth={2.5}
                        isAnimationActive={false}
                        connectNulls
                      />
                      <Bar
                        yAxisId="money"
                        dataKey="Debt"
                        name="Debt Balance"
                        fill="var(--ny-lilac)"
                        barSize={24}
                        radius={[8, 8, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Line
                        yAxisId="pct"
                        type="monotone"
                        dataKey="SavingsRate"
                        name="Savings Rate %"
                        stroke="var(--ny-mint-text)"
                        strokeWidth={2}
                        isAnimationActive={false}
                        connectNulls
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </NyCard>
          </div>
        )}

        {tab === 'scenario' && scenarioResult && (
          <div className="grid gap-6 lg:grid-cols-12">
            <NyCard className="space-y-4 lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 shrink-0 text-ny-guava" />
                    <h2 className="font-display text-base font-semibold text-ny-text">
                      Test Changes ({currency})
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-ny-muted">
                    Test a raise or new loan. Monthly money sliders range from 0–50% of your income.
                  </p>
                </div>
                <NyButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetScenario}
                  className="shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </NyButton>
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

              <div className="border-t border-ny-line pt-3">
                <div className="mb-2 text-xs font-semibold text-ny-text">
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
                      className="h-10 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-1.5 text-base tabular-nums text-ny-text outline-none focus:border-ny-guava sm:text-xs"
                    />
                  </FormField>
                </div>
                {scenarioResult.simulated.newLoanMonthlyPayment > 0 && (
                  <div className="mt-2 text-xs text-ny-muted">
                    Estimated new monthly payment:{' '}
                    <span className="font-semibold text-ny-text">
                      {format(scenarioResult.simulated.newLoanMonthlyPayment)}/mo
                    </span>
                  </div>
                )}
              </div>
            </NyCard>

            <div className="min-w-0 space-y-4 lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <NyCard>
                  <div className="text-xs font-semibold text-ny-muted">Safe to Spend (Monthly)</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 tabular-nums">
                    <span className="font-display text-xl font-bold text-ny-text">
                      {format(scenarioResult.simulated.safeToSpendMonthly)}
                    </span>
                    <NyPill tone={scenarioResult.deltas.safeToSpendMonthly >= 0 ? 'mint' : 'pink'}>
                      {format(scenarioResult.deltas.safeToSpendMonthly, { signed: true })} vs now
                    </NyPill>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-ny-muted">
                    Now: {format(scenarioResult.baseline.safeToSpendMonthly)} · Per day:{' '}
                    {format(scenarioResult.simulated.safeToSpendDaily)}
                  </div>
                </NyCard>

                <NyCard>
                  <div className="text-xs font-semibold text-ny-muted">Debt Load (Debt vs. Income)</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 tabular-nums">
                    <span className="font-display text-xl font-bold text-ny-text">
                      {scenarioResult.simulated.dtiPct}%
                    </span>
                    <NyPill tone={scenarioResult.deltas.dtiPct <= 0 ? 'mint' : 'pink'}>
                      {scenarioResult.deltas.dtiPct > 0
                        ? `+${scenarioResult.deltas.dtiPct}%`
                        : `${scenarioResult.deltas.dtiPct}%`}
                    </NyPill>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-ny-muted">
                    Now: {scenarioResult.baseline.dtiPct}% · Saved:{' '}
                    {scenarioResult.simulated.savingsRatePct}%
                  </div>
                </NyCard>

                <NyCard>
                  <div className="text-xs font-semibold text-ny-muted">Time Until Debt-Free</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 tabular-nums">
                    <span className="font-display text-xl font-bold text-ny-text">
                      {scenarioResult.simulated.debtPayoffMonths} mo
                    </span>
                    <NyPill tone={scenarioResult.deltas.debtPayoffMonths <= 0 ? 'mint' : 'pink'}>
                      {scenarioResult.deltas.debtPayoffMonths} mo
                    </NyPill>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-ny-muted">
                    Interest change:{' '}
                    {format(scenarioResult.deltas.debtTotalInterest, { signed: true })}
                  </div>
                </NyCard>

                <NyCard>
                  <div className="text-xs font-semibold text-ny-muted">Emergency Backup</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 tabular-nums">
                    <span className="font-display text-xl font-bold text-ny-text">
                      {scenarioResult.simulated.emergencyRunwayMonths} mo
                    </span>
                    <NyPill tone={scenarioResult.deltas.emergencyRunwayMonths >= 0 ? 'mint' : 'pink'}>
                      {scenarioResult.deltas.emergencyRunwayMonths >= 0 ? '+' : ''}
                      {scenarioResult.deltas.emergencyRunwayMonths} mo
                    </NyPill>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-ny-muted">
                    Now: {scenarioResult.baseline.emergencyRunwayMonths} mo
                  </div>
                </NyCard>
              </div>

              <NyCard>
                <h3 className="mb-3 font-display text-sm font-semibold text-ny-text">Current vs. What-If</h3>
                <div className="h-60 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scenarioChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11, fill: 'var(--ny-muted)' }} minTickGap={16} stroke="var(--ny-muted)" />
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
                      <Bar dataKey="Baseline" name="Current" fill="var(--ny-lilac)" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="Simulated" name="What-If" fill="var(--ny-mint)" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </NyCard>
            </div>
          </div>
        )}

        {tab === 'subscriptions' && data && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <NyStatCard
                label="Monthly Bills & Subscriptions"
                value={format(data.anomalies.totalMonthlyRecurringCommitments)}
                sub={`${data.anomalies.activeRecurringCount} active bills`}
                className="col-span-2 sm:col-span-1"
              />
              <NyStatCard
                label="Price Increases Found"
                value={String(data.anomalies.priceHikes.length)}
                sub="Went up 5% or more compared to before"
                tone={data.anomalies.priceHikes.length > 0 ? 'pink' : 'default'}
              />
              <NyStatCard
                label="Possible Double Charges"
                value={String(data.anomalies.duplicateCharges.length)}
                sub="Same place and amount charged twice in one month"
                tone={data.anomalies.duplicateCharges.length > 0 ? 'pink' : 'default'}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <NyCard>
                <h3 className="font-display text-base font-semibold text-ny-text">
                  Subscriptions That Got More Expensive
                </h3>
                {data.anomalies.priceHikes.length === 0 ? (
                  <p className="mt-3 text-xs text-ny-muted">
                    No price increases spotted across your spending history.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {data.anomalies.priceHikes.map((h, i) => (
                      <li
                        key={i}
                        className="rounded-[16px] border border-ny-guava/40 bg-ny-pink-soft/50 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-ny-text">
                          <span>{h.merchant}</span>
                          <NyPill tone="pink">
                            +{h.increasePct}% (+{format(h.increaseAmount)}/mo)
                          </NyPill>
                        </div>
                        <div className="mt-1.5 text-ny-muted">
                          Was {format(h.previousAmount)} → Now {format(h.latestAmount)} ({h.latestMonth}) ·
                          Extra cost per year:{' '}
                          <span className="font-semibold text-ny-text">{format(h.annualizedExtraCost)}/yr</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </NyCard>

              <NyCard>
                <h3 className="font-display text-base font-semibold text-ny-text">
                  Possible Double Charges
                </h3>
                {data.anomalies.duplicateCharges.length === 0 ? (
                  <p className="mt-3 text-xs text-ny-muted">
                    No duplicate charges spotted.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {data.anomalies.duplicateCharges.map((d, i) => (
                      <li
                        key={i}
                        className="rounded-[16px] border border-ny-guava/40 bg-ny-pink-soft/50 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-ny-text">
                          <span>{d.merchant}</span>
                          <NyPill tone="pink">
                            {d.occurrences}x × {format(d.amount)}
                          </NyPill>
                        </div>
                        <div className="mt-1.5 text-ny-muted">
                          Charged {d.occurrences} times in {d.month}.
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </NyCard>
            </div>
          </div>
        )}

        {tab === 'tax' && data && (
          <div className="space-y-5">
            <NyCard className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-ny-mint-text" />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold text-ny-text">
                    {data.taxSummary.year} Tax &amp; Work Reimbursement List
                  </h2>
                  <p className="text-xs text-ny-muted">
                    Total marked: <span className="font-bold text-ny-mint-text">{format(data.taxSummary.totalDeductible)}</span> across{' '}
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
                  className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink hover:brightness-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </a>
                <a
                  href={`/api/analytics/tax?year=${encodeURIComponent(taxYear)}&format=zip&profileId=${activeProfileId}`}
                  className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ny-mint/40 bg-ny-mint-soft px-4 py-2 text-xs font-bold text-ny-mint-text hover:brightness-95"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Year-End Tax ZIP
                </a>
                <NyButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </NyButton>
              </div>
            </NyCard>

            <div className="grid gap-6 lg:grid-cols-3">
              <NyCard>
                <h3 className="mb-3 font-display text-sm font-semibold text-ny-text">By Category</h3>
                {data.taxSummary.byCategory.length === 0 ? (
                  <p className="text-xs text-ny-muted">No tax or work items marked in {taxYear}.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.taxSummary.byCategory.map((c) => (
                      <li
                        key={c.category}
                        className="flex items-center justify-between gap-2 rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-ny-text">
                          <CategoryIcon name={c.category} />
                          <span className="truncate">{c.category} ({c.count})</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-ny-text">{format(c.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </NyCard>

              <div className="ny-rise min-w-0 overflow-hidden rounded-[22px] border border-ny-line bg-ny-card lg:col-span-2">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-ny-line bg-ny-bg/70 font-semibold text-ny-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3">Date</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ny-line">
                      {data.taxSummary.transactions.map((t) => (
                        <tr key={t.id} className="transition-colors hover:bg-ny-bg/40">
                          <td className="whitespace-nowrap px-4 py-2.5 text-ny-muted">{t.date}</td>
                          <td className="px-4 py-2.5 font-medium text-ny-text">
                            <span className="flex items-center gap-1.5">
                              <TransactionIcon description={t.description} categoryName={t.categoryName} type={t.type} />
                              <span>{t.description}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-ny-text">
                            <span className="flex items-center gap-1.5">
                              <CategoryIcon name={t.categoryName} />
                              {t.categoryName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-ny-text">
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
