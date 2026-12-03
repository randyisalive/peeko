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
import { NyInfoTooltip } from './ny/InfoTooltip';
import { PeekoMascot } from './ny/PeekoMascot';

type PresetMode = 'yoy' | 'ytd' | 'custom';

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${Math.round(val)}`;
}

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
  const axisColor = 'var(--ny-muted)';
  const gridColor = 'var(--ny-line)';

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
        setBriefError(json.error || 'Failed to generate Peeko annual brief.');
        return;
      }
      setBriefMarkdown(json.markdown);
    } catch {
      setBriefError("Could not connect to 9Router for Peeko's annual brief.");
    } finally {
      setBriefLoading(false);
    }
  }

  const waterfallData = review
    ? [
        {
          label: 'Start NW',
          amount: fromMinor(review.netWorthWaterfall.startingNetWorthMinor),
          color: 'var(--ny-lilac)',
        },
        {
          label: '+Income',
          amount: fromMinor(review.netWorthWaterfall.incomeMinor),
          color: 'var(--ny-mint)',
        },
        {
          label: '-Expenses',
          amount: -fromMinor(review.netWorthWaterfall.expensesMinor),
          color: 'var(--ny-guava)',
        },
        {
          label: '+Debt Paid',
          amount: fromMinor(review.netWorthWaterfall.debtPaydownMinor),
          color: 'var(--ny-blush)',
        },
        {
          label: 'Market/FX',
          amount: fromMinor(review.netWorthWaterfall.marketAndFxDeltaMinor),
          color: 'var(--ny-muted)',
        },
        {
          label: 'End NW',
          amount: fromMinor(review.netWorthWaterfall.endingNetWorthMinor),
          color: resolvedTheme === 'dark' ? 'var(--ny-milk)' : 'var(--ny-ink)',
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <CalendarRange className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-ny-text">Year-in-Review &amp; Period Comparison</h2>
            <p className="text-xs text-ny-muted">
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
            className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-mint px-4 py-1.5 text-xs font-bold text-ny-ink"
          >
            <Archive className="h-3.5 w-3.5" />
            Year-End Tax ZIP
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="no-print grid grid-cols-1 gap-3 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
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
        <div className="h-56 animate-pulse rounded-[22px] bg-ny-track" />
      ) : (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4 shadow-(--ny-shadow-card)">
              <div className="text-xs font-semibold text-ny-muted">Period Income</div>
              <div className="mt-1 font-display text-xl font-semibold tabular-nums text-ny-mint-text">
                {format(review.current.incomeMinor)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] tabular-nums text-ny-muted">
                {review.deltas.incomeDeltaMinor >= 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ny-mint-text" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-ny-pink-text" />
                )}
                {review.deltas.incomeDeltaPct !== null
                  ? `${review.deltas.incomeDeltaPct > 0 ? '+' : ''}${review.deltas.incomeDeltaPct}% vs prior`
                  : `Prior: ${format(review.previous.incomeMinor)}`}
              </div>
            </div>

            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4 shadow-(--ny-shadow-card)">
              <div className="text-xs font-semibold text-ny-muted">Period Expenses</div>
              <div className="mt-1 font-display text-xl font-semibold tabular-nums text-ny-text">
                {format(review.current.expensesMinor)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] tabular-nums text-ny-muted">
                {review.deltas.expensesDeltaMinor <= 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-ny-mint-text" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ny-pink-text" />
                )}
                {review.deltas.expensesDeltaPct !== null
                  ? `${review.deltas.expensesDeltaPct > 0 ? '+' : ''}${review.deltas.expensesDeltaPct}% vs prior`
                  : `Prior: ${format(review.previous.expensesMinor)}`}
              </div>
            </div>

            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4 shadow-(--ny-shadow-card)">
              <div className="text-xs font-semibold text-ny-muted">Net Cash Flow</div>
              <div
                className={`mt-1 font-display text-xl font-semibold tabular-nums ${
                  review.current.netCashFlowMinor >= 0
                    ? 'text-ny-mint-text'
                    : 'text-ny-pink-text'
                }`}
              >
                {format(review.current.netCashFlowMinor)}
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-ny-muted">
                Prior: {format(review.previous.netCashFlowMinor)}
              </div>
            </div>

            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4 shadow-(--ny-shadow-card)">
              <div className="text-xs font-semibold text-ny-muted">Savings Rate</div>
              <div className="mt-1 font-display text-xl font-semibold tabular-nums text-ny-text">
                {review.current.savingsRatePct}%
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-ny-muted">
                {review.deltas.savingsRateDeltaPts >= 0 ? '+' : ''}
                {review.deltas.savingsRateDeltaPts} pts vs prior ({review.previous.savingsRatePct}%)
              </div>
            </div>
          </div>

          {/* Waterfall + Savings Rate Trajectory */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
              <div className="mb-1 flex items-center gap-1.5">
                <h3 className="font-display text-sm font-semibold text-ny-text">Net Worth Waterfall</h3>
                <NyInfoTooltip
                  label="Net Worth Waterfall"
                  text="Shows how income, expenses, debt paydown, and market or FX changes moved your net worth from start to end of the period."
                />
              </div>
              <p className="mb-3 text-xs text-ny-muted">
                {format(review.netWorthWaterfall.startingNetWorthMinor)} start →{' '}
                {format(review.netWorthWaterfall.endingNetWorthMinor)} end
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                    <YAxis width={54} tick={{ fill: axisColor, fontSize: 11 }} tickFormatter={formatCompactAxis} />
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
                    <Bar dataKey="amount" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                      {waterfallData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-ny-mint-text" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-sm font-semibold text-ny-text">Savings Rate Trajectory (%)</h3>
                    <NyInfoTooltip
                      label="Savings Rate Trajectory (%)"
                      text="Percentage of monthly income kept after expenses across each month in your selected comparison window."
                    />
                  </div>
                  <p className="text-xs text-ny-muted">
                    Month-by-month savings percentage across the selected range
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trajectoryData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="month" padding={{ left: 0, right: 0 }} tick={{ fill: axisColor, fontSize: 11 }} />
                    <YAxis width={46} tick={{ fill: axisColor, fontSize: 11 }} unit="%" />
                    <Tooltip
                      formatter={(val) => `${Number(val) || 0}%`}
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
                    <Area
                      type="monotone"
                      dataKey="savingsRate"
                      baseValue="dataMin"
                      stroke="var(--ny-mint)"
                      fill="var(--ny-mint)"
                      fillOpacity={0.22}
                      strokeWidth={2}
                      isAnimationActive={false}
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top Merchants + Fastest-Growing Categories */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
              <h3 className="mb-3 font-display text-sm font-semibold text-ny-text">Top Merchants</h3>
              {review.topMerchants.length === 0 ? (
                <p className="text-xs text-ny-muted">
                  No expenses recorded in this period.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {review.topMerchants.map((m) => (
                    <li
                      key={m.merchant}
                      className="flex items-center justify-between gap-2 rounded-[14px] bg-ny-bg/60 px-3 py-2"
                    >
                      <span className="min-w-0 truncate font-semibold text-ny-text">
                        {m.merchant} <span className="text-ny-muted">({m.count}×)</span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-ny-text">{format(m.totalMinor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
              <h3 className="mb-3 font-display text-sm font-semibold text-ny-text">Fastest-Growing Categories vs. Prior</h3>
              {review.categoryGrowth.length === 0 ? (
                <p className="text-xs text-ny-muted">
                  No category activity to compare yet.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {review.categoryGrowth.slice(0, 8).map((c) => (
                    <li
                      key={c.name}
                      className="flex items-center justify-between gap-2 rounded-[14px] bg-ny-bg/60 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="truncate font-semibold text-ny-text">
                          {c.name}
                        </span>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <span className="font-bold text-ny-text">{format(c.currentMinor)}</span>
                        <span
                          className={`ml-2 text-[11px] font-bold ${
                            c.deltaMinor > 0
                              ? 'text-ny-pink-text'
                              : 'text-ny-mint-text'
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
          <div className="overflow-hidden rounded-[22px] border border-ny-line bg-ny-card">
            <div className="border-b border-ny-line px-4 py-3.5 sm:px-5">
              <h3 className="font-display text-sm font-semibold text-ny-text">Realized vs. Budgeted Variance</h3>
              <p className="text-xs text-ny-muted">
                Includes any monthly budget overrides configured across the period.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ny-line bg-ny-bg/60 font-bold text-ny-muted">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Budgeted</th>
                    <th className="px-4 py-3 text-right">Actual</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ny-line">
                  {review.budgetVariance.map((row) => (
                    <tr key={row.categoryId}>
                      <td className="px-4 py-2.5 font-semibold text-ny-text">
                        {row.name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ny-muted">
                        {format(row.budgetedMinor)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-bold tabular-nums text-ny-text">
                        {format(row.actualMinor)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2.5 text-right font-bold tabular-nums ${
                          row.varianceMinor >= 0
                            ? 'text-ny-mint-text'
                            : 'text-ny-pink-text'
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
          <div className="rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <PeekoMascot variant="icon" size={24} rimTone="card" label="" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-ny-text">Peeko Annual Brief (Optional)</h3>
                  <p className="text-xs text-ny-muted">
                    Sends only aggregated sanitized period totals (no private notes or account numbers).
                  </p>
                </div>
              </div>
              <MotionButton
                type="button"
                disabled={briefLoading}
                onClick={() => void handleGenerateAiBrief()}
                className="no-print ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-1.5 text-xs font-bold text-ny-ink disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {briefLoading ? 'Peeko is writing...' : 'Ask Peeko for Annual Brief'}
              </MotionButton>
            </div>
            {briefError && (
              <div className="mt-3 rounded-[14px] bg-ny-pink-soft px-3 py-2 text-xs font-semibold text-ny-pink-text">
                {briefError}
              </div>
            )}
            {briefMarkdown && (
              <pre className="mt-3 whitespace-pre-wrap rounded-[16px] border border-ny-line bg-ny-bg/60 p-3.5 font-sans text-xs leading-relaxed text-ny-text">
                {briefMarkdown}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
