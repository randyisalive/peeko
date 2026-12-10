import { describe, expect, it } from 'vitest';
import {
  buildDailySpendingCalendar,
  daysInMonth,
  shiftIsoDate,
  summarizeDailySpending,
  type DailySpendingTransaction,
} from '../daily-spending';

describe('daily spending summaries', () => {
  it('counts split expenses once, separates income and refunds, and excludes transfers from spending', () => {
    const transactions: DailySpendingTransaction[] = [
      {
        id: 1,
        date: '2026-12-09',
        amount: 1000,
        type: 'expense',
        description: 'Grocery and home supplies',
        categoryId: null,
        categoryName: 'Split (2)',
        accountCurrency: 'USD',
        splits: [
          { categoryId: 10, categoryName: 'Groceries', amount: 300 },
          { categoryId: 11, categoryName: 'Home', amount: 700 },
        ],
      },
      {
        id: 2,
        date: '2026-12-09',
        amount: 200000,
        type: 'expense',
        description: 'Taxi',
        categoryId: 12,
        categoryName: 'Transport',
        accountCurrency: 'IDR',
      },
      {
        id: 3,
        date: '2026-12-09',
        amount: 5000,
        type: 'income',
        description: 'Salary',
        categoryId: 13,
        categoryName: 'Salary',
        accountCurrency: 'USD',
      },
      {
        id: 4,
        date: '2026-12-09',
        amount: 250,
        type: 'income',
        description: 'Returned item refund',
        categoryId: 14,
        categoryName: 'Other income',
        accountCurrency: 'USD',
      },
      {
        id: 5,
        date: '2026-12-09',
        amount: 750000,
        type: 'transfer',
        description: 'Move to savings',
        categoryId: null,
        categoryName: 'Uncategorized',
        accountCurrency: 'IDR',
      },
    ];

    const summary = summarizeDailySpending(transactions, '2026-12-09');

    expect(summary.transactionCount).toBe(5);
    expect(summary.expenseTotals).toEqual([
      { currency: 'IDR', amount: 200000 },
      { currency: 'USD', amount: 1000 },
    ]);
    expect(summary.incomeTotals).toEqual([{ currency: 'USD', amount: 5000 }]);
    expect(summary.refundTotals).toEqual([{ currency: 'USD', amount: 250 }]);
    expect(summary.categoryBreakdown).toEqual([
      { categoryId: 12, categoryName: 'Transport', currency: 'IDR', amount: 200000 },
      { categoryId: 11, categoryName: 'Home', currency: 'USD', amount: 700 },
      { categoryId: 10, categoryName: 'Groceries', currency: 'USD', amount: 300 },
    ]);
  });

  it('builds every calendar day and handles leap days and year boundaries without local-time shifts', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2026-13')).toBe(0);
    expect(shiftIsoDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftIsoDate('2024-12-31', 1)).toBe('2025-01-01');
    expect(shiftIsoDate('2025-01-01', -1)).toBe('2024-12-31');

    const calendar = buildDailySpendingCalendar('2024-02', [
      {
        id: 1,
        date: '2024-02-29',
        amount: 123,
        type: 'expense',
        description: 'Leap day coffee',
        categoryId: 1,
        categoryName: 'Dining',
        accountCurrency: 'EUR',
      },
      {
        id: 2,
        date: '2024-03-01',
        amount: 999,
        type: 'expense',
        description: 'Next month',
        categoryId: 1,
        categoryName: 'Dining',
        accountCurrency: 'EUR',
      },
    ]);

    expect(calendar).toHaveLength(29);
    expect(calendar[28].date).toBe('2024-02-29');
    expect(calendar[28].expenseTotals).toEqual([{ currency: 'EUR', amount: 123 }]);
    expect(calendar[27].expenseTotals).toEqual([]);
  });
});
