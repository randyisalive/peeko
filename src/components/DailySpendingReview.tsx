'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { DailyActivityIcon, getDailyActivityAppearance } from '@/components/FinanceIcons';
import { DateInput } from '@/components/form/DateInput';
import { formatMoney, fromMinor } from '@/lib/finance/currency';
import {
  buildDailySpendingCalendar,
  getLocalIsoDate,
  isRefund,
  shiftIsoDate,
  summarizeDailySpending,
  type DailySpendingTransaction,
} from '@/lib/finance/daily-spending';

interface DailySpendingReviewProps {
  month: string;
  currency: string;
  transactions: DailySpendingTransaction[];
  categoryIcons: ReadonlyMap<number | null, { icon?: string }>;
  selectedDate: string;
  loading?: boolean;
  onDateChange: (date: string) => void;
  onAddTransaction: () => void;
  onOpenTransaction: (id: number) => void;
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

const compactRupiah = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function formatPhoneTotal(amount: number, currency: string): string {
  return currency === 'IDR'
    ? compactRupiah.format(fromMinor(amount)).replace(/\s/g, '')
    : formatMoney(amount, currency, { compact: true });
}

function TransactionChip({
  transaction,
  categoryIcon,
  onClick,
}: {
  transaction: DailySpendingTransaction & { accountCurrency: string };
  categoryIcon?: string;
  onClick: () => void;
}) {
  const name = transaction.description || 'Transaction';
  const category = transaction.categoryName || 'Uncategorized';
  const kind = isRefund(transaction) ? 'refund' : transaction.type;
  const sign = transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '−' : '';
  const amount = formatMoney(transaction.amount, transaction.accountCurrency);
  const shortAmount = formatMoney(transaction.amount, transaction.accountCurrency, { compact: true });
  const label = `${name}, ${category}, ${kind}, ${sign}${amount} (${transaction.accountCurrency})`;
  const { Icon, color } = getDailyActivityAppearance(category, categoryIcon, transaction);

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`relative flex h-[22px] min-w-0 items-center justify-center gap-1 rounded px-0.5 hover:brightness-95 @min-[680px]:w-full @min-[680px]:justify-start @min-[680px]:px-1 ${color}`}
    >
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      <span className="hidden min-w-0 flex-1 truncate text-left text-[10px] font-semibold @min-[680px]:block">{name}</span>
      <span className="hidden max-w-[65%] shrink-0 truncate text-[9px] font-bold tabular-nums @min-[680px]:block">
        {sign}{shortAmount}
      </span>
    </button>
  );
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
  categoryIcons,
  selectedDate,
  loading = false,
  onDateChange,
  onAddTransaction,
  onOpenTransaction,
}: DailySpendingReviewProps) {
  const normalizedTransactions = transactions.map((transaction) => ({
    ...transaction,
    accountCurrency: transaction.accountCurrency || currency,
  }));
  const transactionsByDate = new Map<string, typeof normalizedTransactions>();
  for (const transaction of normalizedTransactions) {
    const entries = transactionsByDate.get(transaction.date);
    if (entries) entries.push(transaction);
    else transactionsByDate.set(transaction.date, [transaction]);
  }
  const calendar = buildDailySpendingCalendar(month, normalizedTransactions);
  const selected = summarizeDailySpending(normalizedTransactions, selectedDate);
  const today = getLocalIsoDate();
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
      className="space-y-4 rounded-[22px] border border-ny-line bg-ny-card p-3.5 shadow-(--ny-shadow-card) max-[431px]:space-y-2 max-[431px]:p-1.5 sm:p-4"
    >
      <div className="flex flex-col gap-3 max-[431px]:gap-2 max-[431px]:px-1.5 sm:flex-row sm:items-end sm:justify-between">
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

      <div className="grid gap-4 max-[431px]:gap-2">
        <div className="@container min-w-0 rounded-[18px] border border-ny-line bg-ny-bg/60 p-2 max-[431px]:p-1 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2 max-[431px]:mb-0 max-[431px]:px-1.5">
            <h3 className="font-display text-sm font-semibold text-ny-text">{formatMonthLabel(month)}</h3>
            <span className="text-[11px] text-ny-muted max-[431px]:hidden">Select a date</span>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-ny-muted max-[431px]:gap-0.5 sm:gap-1.5">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((label, index) => (
              <span key={`${label}-${index}`} aria-hidden="true" className="py-1">
                {label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 max-[431px]:gap-0.5 sm:gap-1.5">
            {Array.from({ length: leadingDays }, (_, index) => (
              <span key={`empty-${index}`} aria-hidden="true" />
            ))}
            {calendar.map((day) => {
              const selectedDay = day.date === selectedDate;
              const isToday = day.date === today;
              const spendLabel = day.expenseTotals
                .map((total) => `${formatMoney(total.amount, total.currency)} ${total.currency}`)
                .join(', ');
              const visibleTotals = day.expenseTotals.slice(0, 2);
              const remainingCurrencies = day.expenseTotals.length - visibleTotals.length;
              const otherTotals = [
                ...day.incomeTotals.map(({ amount, currency }) => `Income: ${formatMoney(amount, currency)} ${currency}.`),
                ...day.refundTotals.map(({ amount, currency }) => `Refunds: ${formatMoney(amount, currency)} ${currency}.`),
              ].join(' ');
              const ariaLabel = `${formatDayLabel(day.date)}. Expenses: ${spendLabel || 'none'}. ${day.transactionCount} ${day.transactionCount === 1 ? 'transaction' : 'transactions'}.${otherTotals ? ` ${otherTotals}` : ''}`;
              const visibleTransactions = (transactionsByDate.get(day.date) ?? []).slice(0, 2);
              const remaining = day.transactionCount - visibleTransactions.length;
              const hasOverflow = day.transactionCount > 2;

              return (
                <div
                  key={day.date}
                  data-calendar-date={day.date}
                  className={`relative flex h-[90px] min-w-0 flex-col items-start rounded-[12px] border p-0.5 text-left transition-colors max-[431px]:h-[72px] max-[431px]:p-0 sm:p-1.5 @min-[680px]:h-[128px] ${
                    selectedDay
                      ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink max-[431px]:dark:bg-ny-ink max-[431px]:dark:text-ny-milk'
                      : day.transactionCount > 0
                        ? 'border-ny-line bg-ny-card text-ny-text min-[431px]:hover:border-ny-guava'
                        : 'border-transparent bg-ny-bg/50 text-ny-muted hover:border-ny-line hover:bg-ny-card'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={ariaLabel}
                    aria-pressed={selectedDay}
                    onClick={() => changeDate(day.date)}
                    className="absolute inset-0 rounded-[11px] max-[431px]:hidden"
                  />
                  <button
                    type="button"
                    aria-label={ariaLabel}
                    aria-current={isToday ? 'date' : undefined}
                    aria-pressed={selectedDay}
                    onClick={() => changeDate(day.date)}
                    className="hidden h-full w-full flex-col items-center gap-0.5 rounded-[11px] pt-0.5 pb-1 tabular-nums max-[431px]:flex"
                  >
                    <span aria-hidden="true" className={`text-[11px] leading-4 font-bold ${isToday ? 'underline decoration-2 underline-offset-2' : ''}`}>
                      {Number(day.date.slice(-2))}
                    </span>
                    {visibleTransactions.length > 0 && (
                      <span aria-hidden="true" className="flex h-3.5 max-w-full items-center justify-center gap-px">
                        {visibleTransactions.map((transaction, index) => {
                          const categoryIcon = categoryIcons.get(transaction.categoryId)?.icon;
                          const { Icon, color } = getDailyActivityAppearance(transaction.categoryName, categoryIcon, transaction);
                          return (
                            <span key={transaction.id} className={`flex size-3 shrink-0 items-center justify-center rounded-sm ${color} ${hasOverflow && index === 1 ? 'max-[375px]:hidden' : ''}`}>
                              <Icon className="size-2.5" />
                            </span>
                          );
                        })}
                        {hasOverflow && (
                          <span className="text-[8px] leading-none font-bold">
                            <span className="min-[375px]:hidden">+{remaining + 1}</span>
                            <span className="max-[375px]:hidden">+{remaining}</span>
                          </span>
                        )}
                      </span>
                    )}
                    <span aria-hidden="true" className="min-w-0 max-w-full text-center text-[9px] leading-[10px] font-bold">
                      {visibleTotals.map(({ amount, currency }) => (
                        <span key={currency} className="block">{formatPhoneTotal(amount, currency)}</span>
                      ))}
                      {remainingCurrencies > 0 && <span className="block">+{remainingCurrencies}</span>}
                    </span>
                  </button>
                  <span aria-hidden="true" className="pointer-events-none relative px-0.5 text-[11px] font-bold tabular-nums max-[431px]:hidden">
                    {Number(day.date.slice(-2))}
                  </span>
                  {visibleTransactions.length > 0 && (
                    <div className="flex w-full flex-wrap gap-0.5 max-[431px]:hidden @min-[680px]:flex-col @min-[680px]:flex-nowrap">
                      {visibleTransactions.map((transaction) => (
                        <TransactionChip
                          key={transaction.id}
                          transaction={transaction}
                          categoryIcon={categoryIcons.get(transaction.categoryId)?.icon}
                          onClick={() => {
                            changeDate(day.date);
                            onOpenTransaction(transaction.id);
                          }}
                        />
                      ))}
                    </div>
                  )}
                  {remaining > 0 && (
                    <button
                      type="button"
                      aria-label={`Show ${remaining} more transactions for ${formatDayLabel(day.date)}`}
                      onClick={() => changeDate(day.date)}
                      className="relative rounded px-0.5 text-[9px] font-bold hover:underline max-[431px]:hidden"
                    >
                      +{remaining}<span className="hidden @min-[680px]:inline"> more</span>
                    </button>
                  )}
                  <span aria-hidden="true" className="pointer-events-none relative mt-auto w-full overflow-hidden px-0.5 text-[8px] font-semibold leading-tight tabular-nums max-[431px]:hidden sm:text-[9px]">
                    {visibleTotals.map((total) => (
                      <span key={total.currency} className="block truncate">
                        {formatMoney(total.amount, total.currency, { compact: true })}
                      </span>
                    ))}
                    {remainingCurrencies > 0 && (
                      <span className="block">+{remainingCurrencies} more</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          {loading && <p className="mt-2 text-xs text-ny-muted">Loading daily activity…</p>}
        </div>

        <div className="min-w-0 space-y-3 max-[431px]:space-y-2">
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
                      <span className="flex min-w-0 items-center gap-1.5 text-ny-text">
                        <DailyActivityIcon categoryName={item.categoryName} categoryIcon={categoryIcons.get(item.categoryId)?.icon} />
                        <span className="truncate">{item.categoryName}</span>
                      </span>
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
