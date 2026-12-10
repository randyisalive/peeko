'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { DateInput } from '@/components/form/DateInput';
import { formatMoney } from '@/lib/finance/currency';
import {
  buildDailySpendingCalendar,
  shiftIsoDate,
  summarizeDailySpending,
  type DailySpendingTransaction,
} from '@/lib/finance/daily-spending';

interface DailySpendingReviewProps {
  month: string;
  currency: string;
  transactions: DailySpendingTransaction[];
  selectedDate: string;
  loading?: boolean;
  onDateChange: (date: string) => void;
  onAddTransaction: () => void;
}

function formatDayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMonthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, 1, 12)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function MoneyTotals({
  label,
  totals,
  fallbackCurrency,
}: {
  label: string;
  totals: Array<{ currency: string; amount: number }>;
  fallbackCurrency: string;
}) {
  return (
    <div className="min-w-0 rounded-[18px] border border-ny-line bg-ny-bg/70 p-3">
      <p className="text-[11px] font-bold text-ny-muted">{label}</p>
      {totals.length > 0 ? (
        <div className="mt-1 space-y-0.5">
          {totals.map((total) => (
            <p key={total.currency} className="break-words font-display text-sm font-semibold tabular-nums text-ny-text">
              {formatMoney(total.amount, total.currency)}
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-1 font-display text-sm font-semibold tabular-nums text-ny-text">
          {formatMoney(0, fallbackCurrency)}
        </p>
      )}
    </div>
  );
}

export function DailySpendingReview({
  month,
  currency,
  transactions,
  selectedDate,
  loading = false,
  onDateChange,
  onAddTransaction,
}: DailySpendingReviewProps) {
  const normalizedTransactions = transactions.map((transaction) => ({
    ...transaction,
    accountCurrency: transaction.accountCurrency || currency,
  }));
  const calendar = buildDailySpendingCalendar(month, normalizedTransactions);
  const selected = summarizeDailySpending(normalizedTransactions, selectedDate);
  const [year, monthNumber] = month.split('-').map(Number);
  const leadingDays = calendar.length > 0
    ? new Date(Date.UTC(year, monthNumber - 1, 1, 12)).getUTCDay()
    : 0;

  function changeDate(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    onDateChange(date);
  }

  return (
    <section
      aria-label="Daily spending review"
      className="space-y-4 rounded-[22px] border border-ny-line bg-ny-card p-3.5 shadow-(--ny-shadow-card) sm:p-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-ny-text">Daily spending</h2>
          <p className="mt-1 text-xs text-ny-muted">Choose a day to review spending and its transactions.</p>
        </div>
        <button
          type="button"
          onClick={onAddTransaction}
          className="ny-press inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink"
        >
          <Plus className="h-3.5 w-3.5" />
          Add transaction
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
        <div className="min-w-0 rounded-[18px] border border-ny-line bg-ny-bg/60 p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-ny-text">{formatMonthLabel(month)}</h3>
            <span className="text-[11px] text-ny-muted">Select a date</span>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-ny-muted sm:gap-1.5">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((label, index) => (
              <span key={`${label}-${index}`} aria-hidden="true" className="py-1">
                {label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {Array.from({ length: leadingDays }, (_, index) => (
              <span key={`empty-${index}`} aria-hidden="true" />
            ))}
            {calendar.map((day) => {
              const selectedDay = day.date === selectedDate;
              const spendLabel = day.expenseTotals
                .map((total) => formatMoney(total.amount, total.currency, { compact: true }))
                .join(', ');
              const visibleTotals = day.expenseTotals.slice(0, 2);
              const remainingCurrencies = day.expenseTotals.length - visibleTotals.length;
              const ariaLabel = `${formatDayLabel(day.date)}. Expenses: ${spendLabel || 'none'}. ${day.transactionCount} transactions.`;

              return (
                <button
                  key={day.date}
                  type="button"
                  aria-label={ariaLabel}
                  aria-pressed={selectedDay}
                  onClick={() => changeDate(day.date)}
                  className={`flex min-h-[66px] min-w-0 flex-col items-start justify-between overflow-hidden rounded-[12px] border p-1.5 text-left transition-colors sm:min-h-[74px] sm:p-2 ${
                    selectedDay
                      ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                      : day.transactionCount > 0
                        ? 'border-ny-line bg-ny-card text-ny-text hover:border-ny-guava'
                        : 'border-transparent bg-ny-bg/50 text-ny-muted hover:border-ny-line hover:bg-ny-card'
                  }`}
                >
                  <span className="text-[11px] font-bold tabular-nums">{Number(day.date.slice(-2))}</span>
                  <span className="w-full space-y-0.5 overflow-hidden text-[8px] font-semibold leading-tight tabular-nums sm:text-[9px]">
                    {visibleTotals.map((total) => (
                      <span key={total.currency} className="block truncate">
                        {formatMoney(total.amount, total.currency, { compact: true })}
                      </span>
                    ))}
                    {remainingCurrencies > 0 && (
                      <span className="block">+{remainingCurrencies} more</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          {loading && <p className="mt-2 text-xs text-ny-muted">Loading daily activity…</p>}
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => changeDate(shiftIsoDate(selectedDate, -1))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ny-field bg-ny-bg text-ny-text transition-colors hover:border-ny-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <DateInput
                value={selectedDate}
                onChange={changeDate}
                ariaLabel="Choose spending review date"
                showQuickChips
              />
            </div>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => changeDate(shiftIsoDate(selectedDate, 1))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ny-field bg-ny-bg text-ny-text transition-colors hover:border-ny-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-[18px] border border-ny-line bg-ny-bg/60 p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-ny-text">{formatDayLabel(selectedDate)}</h3>
                <p className="mt-0.5 text-[11px] text-ny-muted">{selected.transactionCount} transactions</p>
              </div>
              {loading && <span className="text-[11px] text-ny-muted">Updating…</span>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <MoneyTotals label="Expenses" totals={selected.expenseTotals} fallbackCurrency={currency} />
              <MoneyTotals label="Income" totals={selected.incomeTotals} fallbackCurrency={currency} />
              <MoneyTotals label="Refunds" totals={selected.refundTotals} fallbackCurrency={currency} />
            </div>

            <div className="mt-3 border-t border-ny-line pt-3">
              <h4 className="text-[11px] font-bold text-ny-muted">Spending by category</h4>
              {selected.categoryBreakdown.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {selected.categoryBreakdown.map((item, index) => (
                    <li
                      key={`${item.currency}-${item.categoryId ?? 'none'}-${item.categoryName}-${index}`}
                      className="flex min-w-0 items-center justify-between gap-3 text-xs"
                    >
                      <span className="min-w-0 truncate text-ny-text">{item.categoryName}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-ny-text">
                        {formatMoney(item.amount, item.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-ny-muted">
                  {selected.transactionCount > 0 ? 'No expenses for this day.' : 'No transactions for this day.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
