import { describe, expect, it } from 'vitest';
import {
  resolveEffectiveCategoryBudget,
  resolveMonthlyCategoryBudgets,
  shiftYearMonth,
} from '../budget-overrides';
import { calculateBudgetRollovers } from '../rollover';
import { calculateAnnualReview } from '../annual-review';
import { evaluateAlerts } from '../alerts';
import { analyzeDataHealth } from '../data-health';
import { buildZipArchive, crc32 } from '@/lib/sync/zip';

describe('Phase 8: Monthly budget overrides & rollover interaction', () => {
  it('resolves overrides without mutating baseline and shifts months accurately', () => {
    expect(shiftYearMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
    expect(resolveEffectiveCategoryBudget(500_00, null)).toBe(500_00);
    expect(resolveEffectiveCategoryBudget(500_00, 850_00)).toBe(850_00);
    expect(resolveEffectiveCategoryBudget(500_00, 0)).toBe(0);

    const resolved = resolveMonthlyCategoryBudgets(
      [
        { id: 1, monthlyBudget: 400_00 },
        { id: 2, monthlyBudget: 250_00 },
      ],
      { 1: 600_00 }
    );
    expect(resolved.get(1)).toEqual({
      baseBudgetMinor: 400_00,
      overrideBudgetMinor: 600_00,
      effectiveBaseBudgetMinor: 600_00,
      isOverridden: true,
    });
    expect(resolved.get(2)).toEqual({
      baseBudgetMinor: 250_00,
      overrideBudgetMinor: null,
      effectiveBaseBudgetMinor: 250_00,
      isOverridden: false,
    });
  });

  it('computes rollover carry-over using overridden previous and current month budgets', () => {
    const categories = [
      { id: 10, monthlyBudget: 200_00, rolloverEnabled: true },
      { id: 11, monthlyBudget: 150_00, rolloverEnabled: false },
    ];
    // Prev month had an override of 300.00 on cat 10, spent 220.00 -> 80.00 carries over
    // Current month has an override of 250.00 on cat 10 -> effective budget = 250.00 + 80.00 = 330.00
    const status = calculateBudgetRollovers(
      categories,
      { 10: 220_00, 11: 100_00 },
      { 10: 130_00, 11: 50_00 },
      {
        prevMonthBudgetsByCat: { 10: 300_00 },
        currMonthBudgetsByCat: { 10: 250_00 },
      }
    );

    expect(status.get(10)).toEqual({
      carryOverMinor: 80_00,
      effectiveBudgetMinor: 330_00,
      currentSpentMinor: 130_00,
      remainingMinor: 200_00,
    });
    expect(status.get(11)).toEqual({
      carryOverMinor: 0,
      effectiveBudgetMinor: 150_00,
      currentSpentMinor: 50_00,
      remainingMinor: 100_00,
    });
  });
});

describe('Phase 8: Annual review YoY waterfall, merchants, growth & variance', () => {
  it('calculates exact minor-unit waterfall identity and ignores soft-deleted rows', () => {
    const review = calculateAnnualReview({
      startDate: '2026-01-01',
      endDate: '2026-02-28',
      compareStartDate: '2025-01-01',
      compareEndDate: '2025-02-28',
      categories: [
        { id: 1, name: 'Groceries', type: 'expense', monthlyBudget: 400_00, color: '#22c55e' },
        { id: 2, name: 'Dining', type: 'expense', monthlyBudget: 200_00, color: '#f59e0b' },
      ],
      budgetOverrides: [
        { categoryId: 1, month: '2026-02', amount: 500_00 }, // Jan 400 + Feb 500 = 900
      ],
      snapshots: [
        { month: '2025-12', totalAssets: 20000_00, totalLiabilities: 5000_00, netWorth: 15000_00 },
        { month: '2026-02', totalAssets: 24500_00, totalLiabilities: 4000_00, netWorth: 20500_00 },
      ],
      currentNetWorthMinor: 20500_00,
      splits: [],
      transactions: [
        // 2026 period
        {
          id: 1,
          date: '2026-01-15',
          amount: 5000_00,
          type: 'income',
          description: 'Salary',
          categoryId: null,
          loanId: null,
        },
        {
          id: 2,
          date: '2026-01-20',
          amount: 350_00,
          type: 'expense',
          description: 'Whole Foods',
          categoryId: 1,
          loanId: null,
        },
        {
          id: 3,
          date: '2026-02-10',
          amount: 450_00,
          type: 'expense',
          description: 'Whole Foods',
          categoryId: 1,
          loanId: null,
        },
        {
          id: 4,
          date: '2026-02-14',
          amount: 1000_00,
          type: 'expense',
          description: 'Auto Loan Payoff',
          categoryId: 2,
          loanId: 9,
        },
        // Soft-deleted row should be excluded completely
        {
          id: 5,
          date: '2026-02-18',
          amount: 9999_00,
          type: 'expense',
          description: 'Ghost Expense',
          categoryId: 2,
          loanId: null,
          deletedAt: '2026-02-19T00:00:00Z',
        },
        // 2025 comparison period
        {
          id: 6,
          date: '2025-01-15',
          amount: 4000_00,
          type: 'income',
          description: 'Salary',
          categoryId: null,
          loanId: null,
        },
        {
          id: 7,
          date: '2025-01-25',
          amount: 300_00,
          type: 'expense',
          description: 'Whole Foods',
          categoryId: 1,
          loanId: null,
        },
      ],
    });

    expect(review.current.incomeMinor).toBe(5000_00);
    expect(review.current.expensesMinor).toBe(1800_00);
    expect(review.current.netCashFlowMinor).toBe(3200_00);
    expect(review.deltas.incomeDeltaMinor).toBe(1000_00);
    expect(review.deltas.incomeDeltaPct).toBe(25);

    const wf = review.netWorthWaterfall;
    expect(
      wf.startingNetWorthMinor +
        wf.incomeMinor -
        wf.expensesMinor +
        wf.debtPaydownMinor +
        wf.marketAndFxDeltaMinor
    ).toBe(wf.endingNetWorthMinor);
    expect(wf.debtPaydownMinor).toBe(1000_00);
    expect(wf.marketAndFxDeltaMinor).toBe(1300_00); // 15000 + 5000 - 1800 + 1000 = 19200 -> 20500 = +1300

    expect(review.topMerchants[0]).toEqual({
      merchant: 'Auto Loan Payoff',
      totalMinor: 1000_00,
      count: 1,
    });
    expect(review.topMerchants[1]).toEqual({
      merchant: 'Whole Foods',
      totalMinor: 800_00,
      count: 2,
    });

    const groceryVariance = review.budgetVariance.find((b) => b.categoryId === 1);
    expect(groceryVariance?.budgetedMinor).toBe(900_00);
    expect(groceryVariance?.actualMinor).toBe(800_00);
    expect(groceryVariance?.varianceMinor).toBe(100_00);
  });
});

describe('Phase 8: Alerts, Data Health & ZIP archive', () => {
  it('evaluates alerts across signals, custom rules, and respects dismissals', () => {
    const baseInput = {
      month: '2026-12',
      todayIso: '2026-12-10',
      recurringItems: [
        {
          id: 1,
          name: 'Electric Bill',
          amount: 120_00,
          type: 'expense',
          frequency: 'monthly',
          nextDueDate: '2026-12-08',
          isActive: true,
        },
        {
          id: 2,
          name: 'Internet',
          amount: 60_00,
          type: 'expense',
          frequency: 'monthly',
          nextDueDate: '2026-12-13',
          isActive: true,
        },
      ],
      creditUtilization: [
        {
          accountId: 5,
          accountName: 'Sapphire Card',
          utilizationPct: 45,
          balance: 4500_00,
          creditLimit: 10000_00,
        },
      ],
      transactions: [
        {
          id: 99,
          date: '2026-12-05',
          amount: 600_00,
          type: 'expense',
          description: 'Emergency Repair',
        },
      ],
      categoryProgress: [
        {
          id: 3,
          name: 'Dining',
          type: 'expense',
          effectiveBudgetMinor: 200_00,
          spentMinor: 220_00,
        },
      ],
      statementReviews: [
        {
          accountId: 1,
          accountName: 'Checking',
          month: '2026-11',
          unmatchedCount: 2,
          differenceMinor: 15_00,
          completedAt: null,
        },
      ],
      syncTargets: [
        { id: 1, name: 'NAS WebDAV', lastStatus: 'error', lastError: 'Timeout' },
      ],
      rules: [
        { id: 1, ruleType: 'large_expense', thresholdValue: 500_00, isActive: true },
        { id: 2, ruleType: 'upcoming_bill_days', thresholdValue: 5, isActive: true },
      ],
      dismissedKeys: [] as string[],
    };

    const allAlerts = evaluateAlerts(baseInput);
    expect(allAlerts.some((a) => a.category === 'recurring' && a.severity === 'critical')).toBe(true);
    expect(allAlerts.some((a) => a.key === 'recurring-upcoming:2:2026-12-13')).toBe(true);
    expect(allAlerts.some((a) => a.category === 'credit_card')).toBe(true);
    expect(allAlerts.some((a) => a.category === 'backup')).toBe(true);
    expect(allAlerts.some((a) => a.category === 'budget')).toBe(true);
    expect(allAlerts.some((a) => a.category === 'large_expense')).toBe(true);
    expect(allAlerts.some((a) => a.category === 'reconciliation')).toBe(true);

    const afterDismiss = evaluateAlerts({
      ...baseInput,
      dismissedKeys: ['backup-failed:1'],
    });
    expect(afterDismiss.some((a) => a.key === 'backup-failed:1')).toBe(false);
    expect(afterDismiss.length).toBe(allAlerts.length - 1);
  });

  it('detects uncategorized items, orphaned transfers, and stale FX rates', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const report = analyzeDataHealth({
      baseCurrency: 'USD',
      now,
      accountIds: new Set([1, 2]),
      transactions: [
        {
          id: 1,
          date: '2026-11-15',
          description: 'Mystery Charge',
          type: 'expense',
          categoryId: null,
          accountId: 1,
          toAccountId: null,
        },
        {
          id: 2,
          date: '2026-11-16',
          description: 'Broken Transfer',
          type: 'transfer',
          categoryId: null,
          accountId: 1,
          toAccountId: 999,
        },
        {
          id: 3,
          date: '2026-11-17',
          description: 'Deleted Uncategorized',
          type: 'expense',
          categoryId: null,
          accountId: 1,
          toAccountId: null,
          deletedAt: '2026-11-18T00:00:00Z',
        },
      ],
      fxRates: [
        { currency: 'USD', rateToBase: 1, updatedAt: '2025-01-01T00:00:00Z' },
        { currency: 'EUR', rateToBase: 1.08, updatedAt: '2026-09-01T00:00:00Z' },
        { currency: 'GBP', rateToBase: 1.27, updatedAt: '2026-11-25T00:00:00Z' },
      ],
    });

    expect(report.uncategorizedCount).toBe(1);
    expect(report.orphanedTransferCount).toBe(1);
    expect(report.staleFxCount).toBe(1);
    expect(report.staleFxCurrencies[0].currency).toBe('EUR');
    expect(report.totalIssues).toBe(3);
  });

  it('builds a valid ZIP archive with CRC32 and EOCD trailer', () => {
    const sampleData = Buffer.from('date,amount\n2026-12-01,25.00\n', 'utf8');
    const zip = buildZipArchive([
      { name: 'tax-deductible-2026.csv', data: sampleData },
      { name: 'receipts/test.txt', data: 'hello receipt' },
    ]);

    // Local file header signature PK\x03\x04
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    // CRC32 matches sampleData at offset 14
    expect(zip.readUInt32LE(14)).toBe(crc32(sampleData));
    // EOCD signature PK\x05\x06 at end - 22 bytes
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
    // Entry count = 2
    expect(zip.readUInt16LE(zip.length - 14)).toBe(2);
  });
});
