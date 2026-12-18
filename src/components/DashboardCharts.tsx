'use client';

import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fromMinor } from '@/lib/finance/currency';
import { useFinance } from './FinanceContext';

const NY_SEGMENT_COLORS = [
  'var(--ny-guava)',
  'var(--ny-mint)',
  'var(--ny-lilac)',
  'var(--ny-blush)',
  'var(--ny-text)',
  'var(--ny-muted)',
];

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${Math.round(val)}`;
}

export function CategorySpendBar({
  data,
}: {
  data: Array<{
    categoryId?: number | null;
    name: string;
    spent: number;
    budget?: number;
    pctUsed?: number;
    color?: string;
  }>;
}) {
  const { format } = useFinance();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const nonZero = data.filter((d) => d.spent > 0);
  const total = nonZero.reduce((sum, item) => sum + item.spent, 0);

  if (nonZero.length === 0 || total <= 0) {
    return (
      <div className="flex h-44 items-center justify-center text-sm text-ny-muted">
        No spending recorded for this month yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        role="img"
        aria-label="Spending by category breakdown"
        className="flex w-full items-center gap-1 py-1"
      >
        {nonZero.map((entry, idx) => {
          const sharePct = Math.max(2, (entry.spent / total) * 100);
          const color = NY_SEGMENT_COLORS[idx % NY_SEGMENT_COLORS.length];
          const isActive = hoveredIdx === idx;
          return (
            <button
              key={`${entry.name}-${idx}`}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              aria-label={`${entry.name}: ${format(entry.spent)} (${Math.round((entry.spent / total) * 100)}%)`}
              style={{ width: `${sharePct}%` }}
              className="relative flex h-7 min-w-[8px] cursor-pointer items-center rounded-[10px] border-0 bg-transparent p-0"
              title={`${entry.name}: ${format(entry.spent)}`}
            >
              <span
                style={{
                  backgroundColor: color,
                  transform: isActive ? 'scaleY(1.3)' : 'scaleY(1)',
                }}
                className={`block h-4 w-full origin-center rounded-[6px] transition-[transform,opacity] duration-200 ${
                  isActive ? 'opacity-100' : hoveredIdx !== null ? 'opacity-55' : 'opacity-100'
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        {nonZero.map((entry, idx) => {
          const color = NY_SEGMENT_COLORS[idx % NY_SEGMENT_COLORS.length];
          const sharePct = Math.round((entry.spent / total) * 100);
          const isActive = hoveredIdx === idx;
          return (
            <div
              key={`${entry.name}-legend-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[14px] border px-3 py-2 text-xs transition-colors ${
                isActive
                  ? 'border-ny-guava bg-ny-pink-soft/50'
                  : 'border-ny-line bg-ny-bg/60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate font-semibold text-ny-text">{entry.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="text-[11px] font-bold text-ny-muted">{sharePct}%</span>
                <span className="font-bold text-ny-text">{format(entry.spent)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategorySpendDonut({
  data,
}: {
  data: Array<{ name: string; spent: number; color: string }>;
}) {
  return <CategorySpendBar data={data} />;
}

export function CashFlowTrendChart({
  data,
}: {
  data: Array<{ month: string; income: number; pendingIncome?: number; expenses: number }>;
}) {
  const { format } = useFinance();
  const hasPending = data.some((d) => (d.pendingIncome ?? 0) > 0);
  const chartData = data.map((d) => ({
    month: d.month,
    Income: fromMinor(d.income),
    PendingIncome: fromMinor(d.pendingIncome ?? 0),
    Expenses: fromMinor(d.expenses),
    rawIncome: d.income,
    rawExpenses: d.expenses,
  }));

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--ny-muted)' }} minTickGap={16} stroke="var(--ny-muted)" />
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
          <Bar
            dataKey="Income"
            name={hasPending ? 'Received Income' : 'Income'}
            stackId="income"
            fill="var(--ny-mint)"
            radius={hasPending ? [0, 0, 0, 0] : [8, 8, 0, 0]}
            isAnimationActive={false}
          />
          {hasPending && (
            <Bar
              dataKey="PendingIncome"
              name="Pending Expected"
              stackId="income"
              fill="var(--ny-lilac)"
              radius={[8, 8, 0, 0]}
              isAnimationActive={false}
            />
          )}
          <Bar dataKey="Expenses" fill="var(--ny-guava)" radius={[8, 8, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function NetWorthTrendChart({
  data,
}: {
  data: Array<{ month: string; netWorth: number; totalAssets: number; totalLiabilities: number }>;
}) {
  const { format } = useFinance();
  const chartData = data.map((d) => ({
    month: d.month,
    NetWorth: fromMinor(d.netWorth),
    Assets: fromMinor(d.totalAssets),
    Liabilities: fromMinor(d.totalLiabilities),
  }));

  const netValues = chartData.map((d) => d.NetWorth);
  const minVal = netValues.length > 0 ? Math.min(...netValues) : 0;
  const maxVal = netValues.length > 0 ? Math.max(...netValues) : 0;
  const spread = maxVal - minVal;
  const pad = spread > 0 ? Math.ceil(spread * 0.15) : Math.max(Math.abs(minVal) * 0.15, 100);
  const yLower = minVal >= 0 ? Math.max(0, minVal - pad) : minVal - pad;
  const yUpper = minVal === 0 && maxVal === 0 ? 100 : maxVal + pad;
  const yDomain: [number, number] = [yLower, yUpper];

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--ny-line)" vertical={false} />
          <XAxis
            dataKey="month"
            padding={{ left: 0, right: 0 }}
            tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
            minTickGap={16}
            stroke="var(--ny-muted)"
          />
          <YAxis
            width={54}
            domain={yDomain}
            tick={{ fontSize: 11, fill: 'var(--ny-muted)' }}
            tickFormatter={formatCompactAxis}
            stroke="var(--ny-muted)"
          />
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
          <Area
            type="monotone"
            dataKey="NetWorth"
            name="Total Wealth"
            baseValue="dataMin"
            stroke="var(--ny-guava)"
            strokeWidth={2.5}
            fill="var(--ny-guava)"
            fillOpacity={0.14}
            isAnimationActive={false}
            connectNulls
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
