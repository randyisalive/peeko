import { describe, expect, it } from 'vitest';
import {
  detectDuplicateTransactions,
  matchCategorizationRule,
  type CategorizationRuleLike,
} from '../rules';
import {
  calculateBudgetRollovers,
  calculatePaycheckAllocation,
} from '../rollover';
import { computeIouSummary, deriveIouStatus } from '../ious';

describe('Phase 5 & 6 finance helpers', () => {
  it('matches categorization rules by priority and match type', () => {
    const rules: CategorizationRuleLike[] = [
      {
        id: 1,
        pattern: 'coffee',
        matchType: 'contains',
        txType: 'expense',
        categoryId: 10,
        accountId: null,
        tags: '["treat"]',
        priority: 50,
        isActive: true,
      },
      {
        id: 2,
        pattern: 'starbucks',
        matchType: 'starts_with',
        txType: 'expense',
        categoryId: 20,
        accountId: 2,
        tags: '["coffee","morning"]',
        priority: 10,
        isActive: true,
      },
      {
        id: 3,
        pattern: 'acme payroll',
        matchType: 'exact',
        txType: 'income',
        categoryId: 30,
        accountId: 1,
        tags: '[]',
        priority: 5,
        isActive: true,
      },
    ];

    const starbucksMatch = matchCategorizationRule(
      { description: 'Starbucks Coffee #42', type: 'expense' },
      rules
    );
    expect(starbucksMatch).toEqual({
      ruleId: 2,
      categoryId: 20,
      accountId: 2,
      tags: ['coffee', 'morning'],
    });

    const inactiveOrWrongType = matchCategorizationRule(
      { description: 'Acme Payroll', type: 'expense' },
      rules
    );
    expect(inactiveOrWrongType).toBeNull();

    const exactIncome = matchCategorizationRule(
      { description: '  ACME PAYROLL ', type: 'income' },
      rules
    );
    expect(exactIncome?.categoryId).toBe(30);
  });

  it('detects likely duplicate imported transactions within +/- 1 day and matching amount', () => {
    const existing = [
      { date: '2026-11-10', amount: 1599, description: 'SPOTIFY USA *1234', type: 'expense' },
      { date: '2026-11-12', amount: 4500, description: 'Trader Joes #210', type: 'expense' },
    ];
    const incoming = [
      { date: '2026-11-11', amount: 1599, description: 'Spotify USA', type: 'expense' },
      { date: '2026-11-12', amount: 4500, description: 'Trader Joes #210', type: 'expense' },
      { date: '2026-11-12', amount: 4500, description: 'Target Run', type: 'expense' },
    ];

    const dups = detectDuplicateTransactions(incoming, existing);
    expect(dups.has(0)).toBe(true);
    expect(dups.has(1)).toBe(true);
    expect(dups.has(2)).toBe(false);
  });

  it('calculates category budget rollovers and paycheck allocations accurately', () => {
    const rolloverMap = calculateBudgetRollovers(
      [
        { id: 1, monthlyBudget: 50000, rolloverEnabled: true },
        { id: 2, monthlyBudget: 20000, rolloverEnabled: false },
      ],
      { 1: 32000, 2: 10000 },
      { 1: 15000, 2: 5000 }
    );

    expect(rolloverMap.get(1)).toEqual({
      carryOverMinor: 18000,
      effectiveBudgetMinor: 68000,
      currentSpentMinor: 15000,
      remainingMinor: 53000,
    });
    expect(rolloverMap.get(2)).toEqual({
      carryOverMinor: 0,
      effectiveBudgetMinor: 20000,
      currentSpentMinor: 5000,
      remainingMinor: 15000,
    });

    expect(
      calculatePaycheckAllocation({
        paycheckMinor: 250000,
        fixedBillsMinor: 110000,
        loanMinsMinor: 40000,
        savingsTargetsMinor: 50000,
      })
    ).toEqual({
      paycheckMinor: 250000,
      bills: 110000,
      loans: 40000,
      savings: 50000,
      totalAllocated: 200000,
      freeToSpend: 50000,
      isDeficit: false,
    });
  });

  it('derives IOU status and net reimbursable summary', () => {
    expect(deriveIouStatus(10000, 0)).toBe('open');
    expect(deriveIouStatus(10000, 4000)).toBe('partial');
    expect(deriveIouStatus(10000, 10000)).toBe('settled');

    const summary = computeIouSummary([
      { direction: 'owed_to_me', amount: 12000, settledAmount: 2000, status: 'partial' },
      { direction: 'i_owe', amount: 3000, settledAmount: 0, status: 'open' },
      { direction: 'owed_to_me', amount: 5000, settledAmount: 5000, status: 'settled' },
    ]);

    expect(summary).toEqual({
      totalOwedToMe: 10000,
      totalIOwe: 3000,
      netReimbursable: 7000,
      openCount: 2,
    });
  });
});
