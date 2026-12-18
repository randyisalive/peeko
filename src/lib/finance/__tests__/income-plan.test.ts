import { describe, expect, it } from 'vitest';
import { evaluateAlerts } from '../alerts';
import { forecastCashFlow } from '../forecast';
import {
  buildMonthlyPlan,
  expandRecurringIncomeForMonth,
  expandRecurringOccurrencesForMonth,
  resolveMonthlyIncome,
  type RecurringItemLike,
} from '../income-plan';

const SALARY_RULE: RecurringItemLike = {
  id: 1,
  name: 'Monthly Salary',
  amount: 10_000_000,
  type: 'income',
  frequency: 'monthly',
  dayOfMonth: 25,
  dateRule: 'fixed_day',
  businessDayOffset: 2,
  nextDueDate: '2026-12-25',
  categoryId: 1,
  accountId: 1,
  autoPost: false,
  isActive: true,
  profileId: 1,
  isPrimaryIncome: true,
};

describe('income-plan: recurring income expansion & monthly resolution', () => {
  it('recognizes planned salary from day 1 before payday arrives', () => {
    const res = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-05',
      recurringItems: [SALARY_RULE],
      transactions: [],
      mode: 'planned',
    });

    expect(res.expected).toBe(10_000_000);
    expect(res.received).toBe(0);
    expect(res.pending).toBe(10_000_000);
    expect(res.surplus).toBe(0);
    expect(res.recognized).toBe(10_000_000);
    expect(res.nextPayday).toEqual({
      sourceId: 1,
      name: 'Monthly Salary',
      date: '2026-12-25',
      amount: 10_000_000,
      daysUntil: 20,
      isOverdue: false,
    });
    expect(res.overdueSources).toHaveLength(0);
  });

  it('keeps scheduled salary pending when a small unplanned side income arrives before payday', () => {
    const res = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-05',
      recurringItems: [SALARY_RULE],
      transactions: [
        {
          id: 101,
          date: '2026-12-04',
          amount: 500_000,
          type: 'income',
          description: 'Logo Freelance',
          categoryId: 2,
          recurringId: null,
        },
      ],
      mode: 'planned',
      surplusBehavior: 'savings',
    });

    expect(res.expected).toBe(10_000_000);
    expect(res.received).toBe(500_000);
    expect(res.pending).toBe(10_000_000);
    expect(res.unplannedReceived).toBe(500_000);
    expect(res.surplus).toBe(500_000);
    expect(res.recognized).toBe(10_000_000);

    const stsMode = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-05',
      recurringItems: [SALARY_RULE],
      transactions: [
        {
          id: 101,
          date: '2026-12-04',
          amount: 500_000,
          type: 'income',
          description: 'Logo Freelance',
          categoryId: 2,
          recurringId: null,
        },
      ],
      mode: 'planned',
      surplusBehavior: 'safe_to_spend',
    });
    expect(stsMode.recognized).toBe(10_500_000);
  });

  it('does not double-count when salary is logged early or on payday', () => {
    const linked = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-22',
      recurringItems: [SALARY_RULE],
      transactions: [
        {
          id: 102,
          date: '2026-12-22',
          amount: 10_000_000,
          type: 'income',
          description: 'Monthly Salary',
          categoryId: 1,
          recurringId: 1,
        },
      ],
    });
    expect(linked.expected).toBe(10_000_000);
    expect(linked.received).toBe(10_000_000);
    expect(linked.pending).toBe(0);
    expect(linked.surplus).toBe(0);
    expect(linked.recognized).toBe(10_000_000);
    expect(linked.nextPayday).toBeNull();

    // Also matches when user logged salary manually without recurringId
    const manual = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-25',
      recurringItems: [SALARY_RULE],
      transactions: [
        {
          id: 103,
          date: '2026-12-25',
          amount: 10_000_000,
          type: 'income',
          description: 'Monthly Salary',
          categoryId: 1,
          recurringId: null,
        },
      ],
    });
    expect(manual.pending).toBe(0);
    expect(manual.recognized).toBe(10_000_000);
  });

  it('flags overdue expected income when payday passes without a logged transaction, while keeping it in plan', () => {
    const res = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-28',
      recurringItems: [SALARY_RULE],
      transactions: [],
      mode: 'planned',
    });

    expect(res.expected).toBe(10_000_000);
    expect(res.recognized).toBe(10_000_000);
    expect(res.pending).toBe(10_000_000);
    expect(res.overdueSources).toHaveLength(1);
    expect(res.overdueSources[0].status).toBe('overdue');
    expect(res.nextPayday?.isOverdue).toBe(true);
  });

  it('computes bonus surplus when salary received exceeds expected and respects surplusBehavior', () => {
    const txWithBonus = [
      {
        id: 104,
        date: '2026-12-25',
        amount: 12_500_000,
        type: 'income',
        description: 'Monthly Salary + Bonus',
        categoryId: 1,
        recurringId: 1,
      },
    ];

    const savingsMode = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-25',
      recurringItems: [SALARY_RULE],
      transactions: txWithBonus,
      mode: 'planned',
      surplusBehavior: 'savings',
    });
    expect(savingsMode.received).toBe(12_500_000);
    expect(savingsMode.surplus).toBe(2_500_000);
    expect(savingsMode.recognized).toBe(10_000_000);

    const stsMode = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-25',
      recurringItems: [SALARY_RULE],
      transactions: txWithBonus,
      mode: 'planned',
      surplusBehavior: 'safe_to_spend',
    });
    expect(stsMode.surplus).toBe(2_500_000);
    expect(stsMode.recognized).toBe(12_500_000);
  });

  it('counts exact occurrences for weekly (5-week month), biweekly (3-paycheck month), and yearly schedules', () => {
    const biweekly: RecurringItemLike = {
      ...SALARY_RULE,
      id: 2,
      name: 'Biweekly Paycheck',
      amount: 2_000,
      frequency: 'biweekly',
      nextDueDate: '2027-01-01',
    };
    // Jan 2027 has Jan 1, Jan 15, Jan 29 -> 3 occurrences
    const biweeklyDates = expandRecurringOccurrencesForMonth(biweekly, '2027-01');
    expect(biweeklyDates).toEqual(['2027-01-01', '2027-01-15', '2027-01-29']);

    const weekly: RecurringItemLike = {
      ...SALARY_RULE,
      id: 3,
      name: 'Weekly Gig',
      amount: 500,
      frequency: 'weekly',
      nextDueDate: '2026-10-02',
    };
    // Oct 2026 Fridays: 2, 9, 16, 23, 30 -> 5 occurrences
    expect(expandRecurringOccurrencesForMonth(weekly, '2026-10')).toHaveLength(5);

    const yearly: RecurringItemLike = {
      ...SALARY_RULE,
      id: 4,
      name: 'Annual Bonus',
      amount: 12_000,
      frequency: 'yearly',
      nextDueDate: '2026-12-15',
    };
    expect(expandRecurringOccurrencesForMonth(yearly, '2026-12')).toEqual(['2026-12-15']);
    expect(expandRecurringOccurrencesForMonth(yearly, '2026-11')).toEqual([]);

    const expanded = expandRecurringIncomeForMonth([biweekly], '2027-01');
    expect(expanded.totalExpected).toBe(6_000);
  });

  it('uses only received income when mode is received_only', () => {
    const res = resolveMonthlyIncome({
      month: '2026-12',
      todayIso: '2026-12-05',
      recurringItems: [SALARY_RULE],
      transactions: [],
      mode: 'received_only',
    });

    expect(res.expected).toBe(10_000_000);
    expect(res.received).toBe(0);
    expect(res.recognized).toBe(0);
  });
});

describe('buildMonthlyPlan: commitments, max spending, cash gap, and reality check', () => {
  it('computes max spending from day 1, avoids double-counting fixed categories, and detects pre-payday cash gap', () => {
    const rentBill: RecurringItemLike = {
      id: 10,
      name: 'Apartment Rent',
      amount: 2_000_000,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 10,
      dateRule: 'fixed_day',
      businessDayOffset: 2,
      nextDueDate: '2026-12-10',
      categoryId: 10,
      accountId: 1,
      autoPost: false,
      isActive: true,
    };

    const plan = buildMonthlyPlan({
      month: '2026-12',
      todayIso: '2026-12-05',
      daysRemainingInMonth: 27,
      recurringItems: [SALARY_RULE, rentBill],
      categories: [
        { id: 10, name: 'Housing & Rent', type: 'expense', bucket: 'needs', isFixed: true, monthlyBudget: 2_000_000 },
        { id: 11, name: 'Groceries', type: 'expense', bucket: 'needs', isFixed: false, monthlyBudget: 2_000_000 },
      ],
      categoryOverrides: new Map(),
      loans: [
        { id: 1, name: 'Car Loan', currentBalance: 20_000_000, minimumPayment: 1_500_000, dueDay: 15, isActive: true },
      ],
      goals: [
        { id: 1, name: 'Emergency Fund', monthlyContribution: 1_500_000, targetAmount: 30_000_000, currentAmount: 5_000_000 },
      ],
      transactions: [
        // 3-month history showing average discretionary spend of 5,000,000 > 4,500,000 max spending
        { id: 1, date: '2026-11-12', amount: 5_000_000, type: 'expense', description: 'Groceries', categoryId: 11 },
        { id: 2, date: '2026-10-12', amount: 5_000_000, type: 'expense', description: 'Groceries', categoryId: 11 },
      ],
      splitsByTransaction: new Map(),
      liquidCashBalance: 1_200_000, // Less than 2M rent + 1.5M loan due before Dec 25!
      incomeMode: 'planned',
      planConfig: { bufferMinor: 500_000, extraSavingsMinor: 0, extraDebtMinor: 0, notes: '' },
    });

    // Commitments: 2M bills + 1.5M loan + 1.5M savings + 0.5M buffer = 5.5M
    expect(plan.commitments.fixedBillsTotal).toBe(2_000_000);
    expect(plan.commitments.loansTotal).toBe(1_500_000);
    expect(plan.commitments.goalsTotal).toBe(1_500_000);
    expect(plan.commitments.totalCommitments).toBe(5_500_000);
    expect(plan.maxSpendingMonthly).toBe(4_500_000);
    expect(plan.safeToSpend.remainingMonthly).toBe(4_500_000);

    // Due before Dec 25 payday: Rent (2M on Dec 10) + Loan (1.5M on Dec 15) = 3.5M; liquid is 1.2M => gap 2.3M
    expect(plan.cashGap.dueBeforePaydayTotal).toBe(3_500_000);
    expect(plan.cashGap.cashGapAmount).toBe(2_300_000);
    expect(plan.cashGap.itemsDueBeforePayday.map((i) => i.status)).toEqual([
      'due_before_payday',
      'due_before_payday',
    ]);

    // 3-month reality check: avg 5M > maxSpending 4.5M
    expect(plan.realityCheck.avgDiscretionary3Months).toBe(5_000_000);
    expect(plan.realityCheck.isUnrealistic).toBe(true);

    // Zero-based allocation: 2M fixed + 2M disc budgets + 1.5M loan + 2M savings&buffer = 7.5M => 2.5M unallocated
    expect(plan.allocation.totalAllocated).toBe(7_500_000);
    expect(plan.allocation.unallocatedOrDeficit).toBe(2_500_000);
  });

  it('treats an applied cash loan installment as debt without changing expected income', () => {
    const plan = buildMonthlyPlan({
      month: '2026-12',
      todayIso: '2026-12-05',
      daysRemainingInMonth: 27,
      recurringItems: [SALARY_RULE],
      categories: [],
      categoryOverrides: new Map(),
      loans: [],
      goals: [],
      transactions: [],
      splitsByTransaction: new Map(),
      liquidCashBalance: 0,
      incomeMode: 'planned',
      planConfig: {
        expectedIncomeOverride: null,
        bufferMinor: 0,
        extraSavingsMinor: 0,
        extraDebtMinor: 0,
        plannedLoanInstallmentMinor: 1_250_000,
        plannedLoanName: 'Cash Loan 15,000,000 (12mo)',
        notes: '',
      },
    });

    expect(plan.income.recognized).toBe(10_000_000);
    expect(plan.income.expected).toBe(10_000_000);
    expect(plan.commitments.loansTotal).toBe(1_250_000);
    expect(plan.maxSpendingMonthly).toBe(8_750_000);
    expect(plan.planConfig.plannedLoanInstallmentMinor).toBe(1_250_000);
    expect(plan.planConfig.plannedLoanName).toBe('Cash Loan 15,000,000 (12mo)');
    expect(
      plan.commitments.loanItems.some(
        (item) =>
          item.id === 'loan-planned-cash-loan' &&
          item.kind === 'loan' &&
          item.plannedAmount === 1_250_000
      )
    ).toBe(true);
    expect(plan.allocation.loansAndExtraDebt).toBe(1_250_000);
  });

  it('uses exact calendar occurrences in forecastCashFlow when nextDueDate is present', () => {
    const fc = forecastCashFlow({
      startingLiquidBalance: 0,
      recurringItems: [
        {
          amount: 2_000,
          type: 'income',
          frequency: 'biweekly',
          isActive: true,
          nextDueDate: '2027-01-01',
        },
      ],
      activeLoans: [],
      monthlyGoalContributions: 0,
      months: 2,
      startMonth: '2026-12',
    });

    // Jan 2027 has 3 biweekly paychecks (Jan 1, 15, 29), Feb 2027 has 2 (Feb 12, 26)
    expect(fc.points[0].month).toBe('2027-01');
    expect(fc.points[0].projectedIncome).toBe(6_000);
    expect(fc.points[1].month).toBe('2027-02');
    expect(fc.points[1].projectedIncome).toBe(4_000);
  });

  it('emits overdue expected income and pre-payday cash gap alerts', () => {
    const alerts = evaluateAlerts({
      month: '2026-12',
      todayIso: '2026-12-26',
      recurringItems: [],
      creditUtilization: [],
      transactions: [],
      categoryProgress: [],
      statementReviews: [],
      syncTargets: [],
      rules: [],
      dismissedKeys: [],
      overdueIncomeSources: [
        { id: 1, name: 'Monthly Salary', pendingAmount: 10_000_000, nextDueDate: '2026-12-25' },
      ],
      cashGap: {
        cashGapAmount: 700_000,
        dueBeforePaydayTotal: 1_500_000,
        paydayDate: '2026-12-28',
      },
    });

    expect(alerts.some((a) => a.category === 'income' && a.key.startsWith('income-overdue:'))).toBe(true);
    expect(alerts.some((a) => a.category === 'cash_gap' && a.key.startsWith('cash-gap:'))).toBe(true);
  });
});
