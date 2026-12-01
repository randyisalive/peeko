'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Archive,
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  Printer,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { AnnualReviewResult } from '@/lib/finance/annual-review';
import { formatMoney, fromMinor } from '@/lib/finance/currency';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { DateInput, FormField, RadixSegmentedControl } from './form';
import { MotionButton } from './MotionPrimitives';

type PresetMode = 'yoy' | 'ytd' | 'custom';

export function AnnualReviewSection() {
  const { activeProfileId, currency, resolvedTheme } = useFinance();
  const format = (m: number) => formatMoney(m, currency);
  const currentYear = new Date().getFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [preset, setPreset] = useState<PresetMode>('yoy');
  const [customStart, setCustomStart] = useState(`${currentYear}-01-01`);
  const [customEnd, setCustomEnd] = useState(todayIso);
  const [customCompareStart, setCustomCompareStart] = useState(`${currentYear - 1}-01-01`);
  const [customCompareEnd, setCustomCompareEnd] = useState(`${currentYear - 1}-${todayIso.slice(5)}`);

  const [briefLoading, setBriefLoading] = useState(false);
  const [briefMarkdown, setBriefMarkdown] = useState<string | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);

  const startDate =
    preset === 'yoy'
      ? `${currentYear}-01-01`
      : preset === 'ytd'
        ? `${currentYear}-01-01`
        : customStart;
  const endDate =
    preset === 'yoy'
      ? `${currentYear}-12-31`
      : preset === 'ytd'
        ? todayIso
        : customEnd;
  const compareStartDate =
    preset === 'yoy'
      ? `${currentYear - 1}-01-01`
      : preset === 'ytd'
        ? `${currentYear - 1}-01-01`
        : customCompareStart;
  const compareEndDate =
    preset === 'yoy'
      ? `${currentYear - 1}-12-31`
      : preset === 'ytd'
        ? `${currentYear - 1}-${todayIso.slice(5)}`
        : customCompareEnd;

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.annualReview(
      activeProfileId,
      startDate,
      endDate,
      compareStartDate,
      compareEndDate
    ),
    queryFn: () => {
      const qs = new URLSearchParams({
        start: startDate,
        end: endDate,
        compareStart: compareStartDate,
        compareEnd: compareEndDate,
        profileId: String(activeProfileId),
      });
      return fetchJson<{ review: AnnualReviewResult; currency: string }>(
        `/api/analytics/annual?${qs.toString()}`
      );
    },
  });

  const review = data?.review;
  const axisColor = resolvedTheme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = resolvedTheme === 'dark' ? '#1e293b' : '#e2e8f0';

  async function handleGenerateAiBrief() {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const res = await fetch('/api/ai/annual-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          compareStartDate,
          compareEndDate,
          profileId: activeProfileId,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        markdown?: string;
        error?: string;
      };
      if (!res.ok || !json.markdown) {
        setBriefError(json.error || 'Failed to generate AI annual brief.');
        return;
      }
      setBriefMarkdown(json.markdown);
    } catch {
      setBriefError('Could not connect to 9Router for the annual brief.');
    } finally {
      setBriefLoading(false);
    }
  }

  const waterfallData = review
    ? [
        {
          label: 'Start NW',
          amount: fromMinor(review.netWorthWaterfall.startingNetWorthMinor),
          color: '#64748b',
        },
        {
          label: '+Income',
          amount: fromMinor(review.netWorthWaterfall.incomeMinor),
          color: '#10b981',
        },
        {
          label: '-Expenses',
          amount: -fromMinor(review.netWorthWaterfall.expensesMinor),
          color: '#f43f5e',
        },
        {
          label: '+Debt Paid',
          amount: fromMinor(review.netWorthWaterfall.debtPaydownMinor),
          color: '#0ea5e9',
        },
        {
          label: 'Market/FX',
          amount: fromMinor(review.netWorthWaterfall.marketAndFxDeltaMinor),
          color: '#8b5cf6',
        },
        {
          label: 'End NW',
          amount: fromMinor(review.netWorthWaterfall.endingNetWorthMinor),
          color: '#0284c7',
        },
      ]
    : [];

  const trajectoryData =
    review?.monthlyTrajectory.map((m) => ({
      month: m.month.slice(5),
      savingsRate: m.savingsRatePct,
      netCashFlow: fromMinor(m.netCashFlowMinor),
    })) ?? [];

  const reviewYear = endDate.slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <CalendarRange className="h-5 w-5 shrink-0 text-sky-500" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">Year-in-Review &amp; Period Comparison</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparing {startDate} – {endDate} vs. {compareStartDate} – {compareEndDate}.
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <RadixSegmentedControl
            layoutId="annual-preset-seg"
            size="sm"
            ariaLabel="Review period preset"
            value={preset}
            onValueChange={(v) => setPreset(v as PresetMode)}
            options={[
              { value: 'yoy', label: `${currentYear} YoY` },
              { value: 'ytd', label: 'YTD vs Prior' },
              { value: 'custom', label: 'Custom Range' },
            ]}
          />
          <a
            href={`/api/analytics/tax?year=${encodeURIComponent(reviewYear)}&format=zip&profileId=${activeProfileId}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Archive className="h-3.5 w-3.5" />
            Year-End Tax ZIP
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="no-print grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
          <FormField label="Period Start">
            <DateInput value={customStart} onChange={setCustomStart} />
          </FormField>
          <FormField label="Period End">
            <DateInput value={customEnd} onChange={setCustomEnd} />
          </FormField>
          <FormField label="Compare Start">
            <DateInput value={customCompareStart} onChange={setCustomCompareStart} />
          </FormField>
          <FormField label="Compare End">
            <DateInput value={customCompareEnd} onChange={setCustomCompareEnd} />
          </FormField>
        </div>
      )}

      {isLoading || !review ? (
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      ) : (
        <>
          {/* Summary KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Period Income</div>
              <div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {format(review.current.incomeMinor)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                {review.deltas.incomeDeltaMinor >= 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5 text-rose-500" />
                )}
                {review.deltas.incomeDeltaPct !== null
                  ? `${review.deltas.incomeDeltaPct > 0 ? '+' : ''}${review.deltas.incomeDeltaPct}% vs prior`
                  : `Prior: ${format(review.previous.incomeMinor)}`}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Period Expenses</div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {format(review.current.expensesMinor)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                {review.deltas.expensesDeltaMinor <= 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5 text-rose-500" />
                )}
                {review.deltas.expensesDeltaPct !== null
                  ? `${review.deltas.expensesDeltaPct > 0 ? '+' : ''}${review.deltas.expensesDeltaPct}% vs prior`
                  : `Prior: ${format(review.previous.expensesMinor)}`}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Net Cash Flow</div>
              <div
                className={`mt-1 text-xl font-bold ${
                  review.current.netCashFlowMinor >= 0
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {format(review.current.netCashFlowMinor)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Prior: {format(review.previous.netCashFlowMinor)}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Savings Rate</div>
              <div className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400">
                {review.current.savingsRatePct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {review.deltas.savingsRateDeltaPts >= 0 ? '+' : ''}
                {review.deltas.savingsRateDeltaPts} pts vs prior ({review.previous.savingsRatePct}%)
              </div>
            </div>
          </div>

          {/* Waterfall + Savings Rate Trajectory */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h3 className="mb-1 text-sm font-semibold">Net Worth Waterfall</h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                {format(review.netWorthWaterfall.startingNetWorthMinor)} start →{' '}
                {format(review.netWorthWaterfall.endingNetWorthMinor)} end
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                    <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                      {waterfallData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                <div>
                  <h3 className="text-sm font-semibold">Savings Rate Trajectory (%)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Month-by-month savings percentage across the selected range
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trajectoryData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="month" tick={{ fill: axisColor, fontSize: 11 }} />
                    <YAxis tick={{ fill: axisColor, fontSize: 11 }} unit="%" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="savingsRate"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.2}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top Merchants + Fastest-Growing Categories */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">Top Merchants</h3>
              {review.topMerchants.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No expenses recorded in this period.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {review.topMerchants.map((m) => (
                    <li
                      key={m.merchant}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                    >
                      <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                        {m.merchant} <span className="text-slate-400">({m.count}×)</span>
                      </span>
                      <span className="shrink-0 font-semibold">{format(m.totalMinor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">Fastest-Growing Categories vs. Prior</h3>
              {review.categoryGrowth.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No category activity to compare yet.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {review.categoryGrowth.slice(0, 8).map((c) => (
                    <li
                      key={c.name}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                          {c.name}
                        </span>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="font-semibold">{format(c.currentMinor)}</span>
                        <span
                          className={`ml-2 text-[11px] font-semibold ${
                            c.deltaMinor > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {c.deltaMinor > 0 ? '+' : ''}
                          {format(c.deltaMinor)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Full-Period Budget Variance Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5">
              <h3 className="text-sm font-semibold">Realized vs. Budgeted Variance</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Includes any monthly budget overrides configured across the period.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Budgeted</th>
                    <th className="px-4 py-3 text-right">Actual</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {review.budgetVariance.map((row) => (
                    <tr key={row.categoryId}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                        {row.name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-500 dark:text-slate-400">
                        {format(row.budgetedMinor)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                        {format(row.actualMinor)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold ${
                          row.varianceMinor >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {row.varianceMinor >= 0 ? '+' : ''}
                        {format(row.varianceMinor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Optional 9Router Annual Brief */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Optional 9Router Annual Brief</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sends only aggregated sanitized period totals (no private notes or account numbers).
                </p>
              </div>
              <MotionButton
                type="button"
                disabled={briefLoading}
                onClick={() => void handleGenerateAiBrief()}
                className="no-print inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {briefLoading ? 'Generating...' : 'Generate Annual AI Brief'}
              </MotionButton>
            </div>
            {briefError && (
              <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {briefError}
              </div>
            )}
            {briefMarkdown && (
              <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                {briefMarkdown}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
