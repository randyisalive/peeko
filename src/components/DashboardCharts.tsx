'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fromMinor } from '@/lib/finance/currency';
import { useFinance } from './FinanceContext';

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${val}`;
}

export function CategorySpendDonut({
  data,
}: {
  data: Array<{ name: string; spent: number; color: string }>;
}) {
  const { format } = useFinance();
  const nonZero = data.filter((d) => d.spent > 0);

  if (nonZero.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No spending recorded for this month yet.
      </div>
    );
  }

  return (
    <div className="h-80 w-full min-w-0 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={nonZero}
            dataKey="spent"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius="46%"
            outerRadius="74%"
            paddingAngle={2}
          >
            {nonZero.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(val) => format(Number(val) || 0)}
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
          <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} iconSize={8} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CashFlowTrendChart({
  data,
}: {
  data: Array<{ month: string; income: number; expenses: number }>;
}) {
  const { format } = useFinance();
  const chartData = data.map((d) => ({
    month: d.month,
    Income: fromMinor(d.income),
    Expenses: fromMinor(d.expenses),
    rawIncome: d.income,
    rawExpenses: d.expenses,
  }));

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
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
          <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
          <Bar dataKey="Expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} />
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

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
          <defs>
            <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
            </linearGradient>
          </defs>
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
          <Area
            type="monotone"
            dataKey="NetWorth"
            name="Total Wealth"
            stroke="#0ea5e9"
            strokeWidth={2.5}
            fill="url(#nwGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
