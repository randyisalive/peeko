import { renderToBuffer } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import { SpendingReportDocument } from '@/components/pdf/SpendingReportDocument';
import {
  buildDonutArcPath,
  buildSpendingReportData,
  computeNiceAxisMax,
  formatPdfMoney,
  getIsoWeekRange,
  sanitizePdfText,
  type SpendingReportTransaction,
} from '../spending-report';

function expectValidPdfBuffer(buffer: Buffer, minBytes = 1500) {
  expect(Buffer.isBuffer(buffer)).toBe(true);
  expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(buffer.length).toBeGreaterThan(minBytes);
}

describe('spending report helpers and PDF generation', () => {
  it('computes Monday-to-Sunday ISO week ranges across boundaries and leap years', () => {
    // Wednesday 2026-12-16 -> Mon 2026-12-14 to Sun 2026-12-20
    expect(getIsoWeekRange('2026-12-16')).toEqual({
      from: '2026-12-14',
      to: '2026-12-20',
      dates: [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ],
    });

    // Monday stays start of week
    expect(getIsoWeekRange('2026-12-14').from).toBe('2026-12-14');
    expect(getIsoWeekRange('2026-12-14').to).toBe('2026-12-20');

    // Sunday stays end of week
    expect(getIsoWeekRange('2026-12-20').from).toBe('2026-12-14');
    expect(getIsoWeekRange('2026-12-20').to).toBe('2026-12-20');

    // Year boundary: Thursday 2026-01-01 -> Mon 2025-12-29 to Sun 2026-01-04
    expect(getIsoWeekRange('2026-01-01')).toMatchObject({
      from: '2025-12-29',
      to: '2026-01-04',
    });

    // Leap year month boundary: Thursday 2024-02-29 -> Mon 2024-02-26 to Sun 2024-03-03
    expect(getIsoWeekRange('2024-02-29')).toMatchObject({
      from: '2024-02-26',
      to: '2024-03-03',
    });
  });

  it('sanitizes PDF text and computes clean axis scales', () => {
    expect(sanitizePdfText('Coffee\u00A0Shop \u2212 $5.00 \u2014 \u201CYum\u201D ☕️🎉')).toBe(
      'Coffee Shop - $5.00 - "Yum"'
    );

    expect(computeNiceAxisMax(0)).toEqual({
      max: 100,
      ticks: [0, 25, 50, 75, 100],
    });
    expect(computeNiceAxisMax(-50)).toEqual({
      max: 100,
      ticks: [0, 25, 50, 75, 100],
    });

    const axis = computeNiceAxisMax(8500);
    expect(axis.max).toBe(10000);
    expect(axis.ticks).toEqual([0, 2500, 5000, 7500, 10000]);

    const tighterAxis = computeNiceAxisMax(25000);
    expect(tighterAxis.max).toBe(32000);
    expect(tighterAxis.ticks).toEqual([0, 8000, 16000, 24000, 32000]);

    expect(formatPdfMoney(150_000_000, 'IDR', { compact: true })).not.toBe(
      formatPdfMoney(200_000_000, 'IDR', { compact: true })
    );

    const arc = buildDonutArcPath(59, 59, 52, 33, 0, 90);
    expect(arc).toContain('M ');
    expect(arc).toContain(' A ');
    expect(arc.endsWith('Z')).toBe(true);
  });

  it('builds accurate daily report view models with splits, refunds, transfers, and donut angles', () => {
    const transactions: SpendingReportTransaction[] = [
      {
        id: 1,
        date: '2026-12-15',
        amount: 10000,
        type: 'expense',
        description: 'Supermarket run',
        categoryId: null,
        categoryName: 'Split (2)',
        accountCurrency: 'USD',
        accountName: 'Checking',
        splits: [
          { categoryId: 10, categoryName: 'Groceries', amount: 7000 },
          { categoryId: 11, categoryName: 'Home', amount: 3000 },
        ],
      },
      {
        id: 2,
        date: '2026-12-15',
        amount: 2500,
        type: 'expense',
        description: 'Morning coffee',
        categoryId: 12,
        categoryName: 'Dining',
        categoryColor: '#FF5C7A',
        accountCurrency: 'USD',
        accountName: 'Card',
      },
      {
        id: 3,
        date: '2026-12-15',
        amount: 50000,
        type: 'income',
        description: 'Client invoice',
        categoryId: 20,
        categoryName: 'Income',
        accountCurrency: 'USD',
        accountName: 'Checking',
      },
      {
        id: 4,
        date: '2026-12-15',
        amount: 1500,
        type: 'income',
        description: 'Returned shirt refund',
        categoryId: 21,
        categoryName: 'Refund',
        accountCurrency: 'USD',
        accountName: 'Card',
      },
      {
        id: 5,
        date: '2026-12-15',
        amount: 20000,
        type: 'transfer',
        description: 'Move to savings',
        categoryId: null,
        categoryName: 'Uncategorized',
        accountCurrency: 'USD',
        accountName: 'Checking',
        toAccountName: 'Savings',
      },
      {
        id: 6,
        date: '2026-12-16',
        amount: 9999,
        type: 'expense',
        description: 'Next day item (excluded)',
        categoryId: 12,
        categoryName: 'Dining',
        accountCurrency: 'USD',
      },
    ];

    const report = buildSpendingReportData({
      period: 'daily',
      selectedDate: '2026-12-15',
      transactions,
      defaultCurrency: 'USD',
      ownerName: 'Rei',
      generatedAt: new Date('2026-12-15T12:00:00Z'),
    });

    expect(report.from).toBe('2026-12-15');
    expect(report.to).toBe('2026-12-15');
    expect(report.filename).toBe('peeko-daily-report-2026-12-15.pdf');
    expect(report.transactionCount).toBe(5);
    expect(report.expenseCount).toBe(2);
    expect(report.incomeCount).toBe(1);
    expect(report.refundCount).toBe(1);
    expect(report.transferCount).toBe(1);
    expect(report.expenseTotals).toEqual([{ currency: 'USD', amount: 12500 }]);
    expect(report.incomeTotals).toEqual([{ currency: 'USD', amount: 50000 }]);
    expect(report.refundTotals).toEqual([{ currency: 'USD', amount: 1500 }]);
    expect(report.netTotals).toEqual([{ currency: 'USD', amount: 39000 }]);
    expect(report.topCategory?.label).toBe('Groceries');
    expect(report.largestExpense?.label).toBe('Supermarket run');
    expect(report.categoryBars.map((c) => [c.categoryName, c.amount])).toEqual([
      ['Groceries', 7000],
      ['Home', 3000],
      ['Dining', 2500],
    ]);

    const firstStart = report.donutSlices[0].startAngle;
    const lastEnd = report.donutSlices[report.donutSlices.length - 1].endAngle;
    expect(firstStart).toBe(0);
    expect(lastEnd).toBe(360);

    expect(report.cashflowBars.map((b) => [b.key, b.signedAmount])).toEqual([
      ['expense', -12500],
      ['income', 50000],
      ['refund', 1500],
      ['net', 39000],
    ]);
  });

  it('builds weekly report series, multi-currency totals, peak day, and averages', () => {
    const transactions: SpendingReportTransaction[] = [
      {
        id: 1,
        date: '2026-12-14',
        amount: 4000,
        type: 'expense',
        description: 'Monday groceries',
        categoryId: 1,
        categoryName: 'Groceries',
        accountCurrency: 'USD',
      },
      {
        id: 2,
        date: '2026-12-16',
        amount: 14000,
        type: 'expense',
        description: 'Wednesday flight',
        categoryId: 2,
        categoryName: 'Travel',
        accountCurrency: 'USD',
      },
      {
        id: 3,
        date: '2026-12-18',
        amount: 15000000,
        type: 'expense',
        description: 'Jakarta hotel',
        categoryId: 2,
        categoryName: 'Travel',
        accountCurrency: 'IDR',
      },
      {
        id: 4,
        date: '2026-12-20',
        amount: 80000,
        type: 'income',
        description: 'Weekly payout',
        categoryId: 3,
        categoryName: 'Salary',
        accountCurrency: 'USD',
      },
    ];

    const report = buildSpendingReportData({
      period: 'weekly',
      selectedDate: '2026-12-16',
      transactions,
      defaultCurrency: 'USD',
      generatedAt: new Date('2026-12-20T12:00:00Z'),
    });

    expect(report.from).toBe('2026-12-14');
    expect(report.to).toBe('2026-12-20');
    expect(report.filename).toBe('peeko-weekly-report-2026-12-14_to_2026-12-20.pdf');
    expect(report.hasOtherCurrencies).toBe(true);
    expect(report.chartCurrency).toBe('USD');
    expect(report.dailySeries).toHaveLength(7);
    expect(report.activeSpendDays).toBe(2);
    expect(report.averageDailyExpense).toBe(Math.round(18000 / 7));
    expect(report.dailySeries.find((d) => d.date === '2026-12-16')?.isPeakExpense).toBe(true);
    expect(report.dailySeries.find((d) => d.date === '2026-12-14')?.isPeakExpense).toBe(false);
    expect(report.expenseTotals).toEqual([
      { currency: 'IDR', amount: 15000000 },
      { currency: 'USD', amount: 18000 },
    ]);
  });

  it('handles empty periods cleanly without NaN values', () => {
    const emptyDaily = buildSpendingReportData({
      period: 'daily',
      selectedDate: '2026-12-15',
      transactions: [],
      defaultCurrency: 'USD',
    });

    expect(emptyDaily.transactionCount).toBe(0);
    expect(emptyDaily.donutSlices).toEqual([]);
    expect(emptyDaily.categoryBars).toEqual([]);
    expect(emptyDaily.savingsRatePct).toBeNull();
    expect(emptyDaily.averageDailyExpense).toBe(0);
    expect(Number.isNaN(emptyDaily.averageDailyExpense)).toBe(false);
  });

  it('renders valid multi-page and edge-case PDFs via @react-pdf/renderer', async () => {
    // 1. Populated Daily PDF
    const dailyReport = buildSpendingReportData({
      period: 'daily',
      selectedDate: '2026-12-15',
      defaultCurrency: 'USD',
      ownerName: 'Peeko Tester',
      transactions: [
        {
          id: 1,
          date: '2026-12-15',
          amount: 4500,
          type: 'expense',
          description: 'Coffee & Lunch ☕️',
          categoryId: 1,
          categoryName: 'Dining',
          categoryColor: '#FF5C7A',
          accountCurrency: 'USD',
          accountName: 'Card',
        },
        {
          id: 2,
          date: '2026-12-15',
          amount: 12000,
          type: 'expense',
          description: 'Weekly Market',
          categoryId: 2,
          categoryName: 'Groceries',
          categoryColor: '#0F8B6A',
          accountCurrency: 'USD',
          accountName: 'Checking',
        },
        {
          id: 3,
          date: '2026-12-15',
          amount: 60000,
          type: 'income',
          description: 'Freelance deposit',
          categoryId: 3,
          categoryName: 'Salary',
          accountCurrency: 'USD',
          accountName: 'Checking',
        },
      ],
    });
    const dailyPdf = await renderToBuffer(
      SpendingReportDocument({ report: dailyReport })
    );
    expectValidPdfBuffer(dailyPdf);

    // 2. Multi-page Weekly PDF (40 transactions, multi-currency, splits, refunds, transfers, >6 categories)
    const manyWeeklyTransactions: SpendingReportTransaction[] = Array.from(
      { length: 40 },
      (_, idx) => {
        const dayOffset = idx % 7;
        const date = `2026-12-${String(14 + dayOffset).padStart(2, '0')}`;
        const catIdx = idx % 8;
        if (idx === 0) {
          return {
            id: idx + 1,
            date,
            amount: 15000,
            type: 'expense',
            description: 'Split household order',
            categoryId: null,
            categoryName: 'Split (2)',
            accountCurrency: 'USD',
            accountName: 'Checking',
            splits: [
              { categoryId: 1, categoryName: 'Groceries', amount: 9000 },
              { categoryId: 2, categoryName: 'Home', amount: 6000 },
            ],
          };
        }
        if (idx === 5) {
          return {
            id: idx + 1,
            date,
            amount: 25000000,
            type: 'expense',
            description: 'IDR travel expense',
            categoryId: 10,
            categoryName: 'Travel',
            accountCurrency: 'IDR',
            accountName: 'IDR Bank',
          };
        }
        if (idx === 10) {
          return {
            id: idx + 1,
            date,
            amount: 3200,
            type: 'income',
            description: 'Store refund',
            refundOfTransactionId: 2,
            categoryId: 11,
            categoryName: 'Shopping',
            accountCurrency: 'USD',
            accountName: 'Card',
          };
        }
        if (idx === 15) {
          return {
            id: idx + 1,
            date,
            amount: 30000,
            type: 'transfer',
            description: 'Savings transfer',
            categoryId: null,
            categoryName: 'Uncategorized',
            accountCurrency: 'USD',
            accountName: 'Checking',
            toAccountName: 'Savings',
          };
        }
        if (idx % 9 === 0) {
          return {
            id: idx + 1,
            date,
            amount: 45000,
            type: 'income',
            description: `Client payment #${idx}`,
            categoryId: 12,
            categoryName: 'Salary',
            accountCurrency: 'USD',
            accountName: 'Checking',
          };
        }
        return {
          id: idx + 1,
          date,
          amount: 1200 + idx * 350,
          type: 'expense',
          description: `Merchant item #${idx}`,
          categoryId: catIdx + 1,
          categoryName: `Category ${catIdx + 1}`,
          accountCurrency: 'USD',
          accountName: 'Credit Card',
          notes: idx % 4 === 0 ? 'Recurring weekly errand' : '',
        };
      }
    );

    const weeklyReport = buildSpendingReportData({
      period: 'weekly',
      selectedDate: '2026-12-16',
      transactions: manyWeeklyTransactions,
      defaultCurrency: 'USD',
      ownerName: 'Rei',
    });
    expect(weeklyReport.donutSlices.some((s) => s.categoryName === 'Other')).toBe(true);
    const weeklyPdf = await renderToBuffer(
      SpendingReportDocument({ report: weeklyReport })
    );
    expectValidPdfBuffer(weeklyPdf, 4000);

    // 3. Single-category 100% donut case
    const singleCategoryReport = buildSpendingReportData({
      period: 'daily',
      selectedDate: '2026-12-15',
      defaultCurrency: 'USD',
      transactions: [
        {
          id: 101,
          date: '2026-12-15',
          amount: 5500,
          type: 'expense',
          description: 'Only coffee',
          categoryId: 1,
          categoryName: 'Dining',
          accountCurrency: 'USD',
        },
      ],
    });
    expect(singleCategoryReport.donutSlices).toHaveLength(1);
    const singleCatPdf = await renderToBuffer(
      SpendingReportDocument({ report: singleCategoryReport })
    );
    expectValidPdfBuffer(singleCatPdf);

    // 4. Empty Daily and Empty Weekly PDFs
    const emptyDaily = buildSpendingReportData({
      period: 'daily',
      selectedDate: '2026-12-15',
      defaultCurrency: 'USD',
      transactions: [],
    });
    const emptyWeekly = buildSpendingReportData({
      period: 'weekly',
      selectedDate: '2026-12-15',
      defaultCurrency: 'USD',
      transactions: [],
    });
    const emptyDailyPdf = await renderToBuffer(
      SpendingReportDocument({ report: emptyDaily })
    );
    const emptyWeeklyPdf = await renderToBuffer(
      SpendingReportDocument({ report: emptyWeekly })
    );
    expectValidPdfBuffer(emptyDailyPdf);
    expectValidPdfBuffer(emptyWeeklyPdf);
  }, 20_000);
});
