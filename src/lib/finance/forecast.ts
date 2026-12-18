import { expandRecurringOccurrencesForMonth } from './income-plan';

export interface ForecastRecurringInput {
  amount: number;
  type: string; // 'income' | 'expense'
  frequency: string; // 'weekly' | 'biweekly' | 'monthly' | 'yearly'
  isActive: boolean;
  dayOfMonth?: number;
  dateRule?: string | null;
  businessDayOffset?: number | null;
  nextDueDate?: string;
}

export interface ForecastLoanInput {
  id: number;
  name: string;
  currentBalance: number;
  apr: number;
  minimumPayment: number;
}

export interface ForecastMonthPoint {
  monthOffset: number;
  month: string; // YYYY-MM
  projectedIncome: number;
  projectedExpenses: number;
  projectedLoanPayments: number;
  projectedGoalContributions: number;
  netCashFlow: number;
  endingLiquidBalance: number;
  remainingDebtBalance: number;
}

export interface CashFlowForecastResult {
  points: ForecastMonthPoint[];
  lowestBalance: number;
  lowestBalanceMonth: string;
  negativeMonthsCount: number;
  endingBalance: number;
}

function toMonthlyEquivalent(amount: number, frequency: string): number {
  if (frequency === 'weekly') return amount * 4;
  if (frequency === 'biweekly') return amount * 2;
  if (frequency === 'yearly') return Math.round(amount / 12);
  return amount;
}

function getRecurringAmountForMonth(item: ForecastRecurringInput, ym: string): number {
  if (!item.isActive) return 0;
  if (item.nextDueDate) {
    const dates = expandRecurringOccurrencesForMonth(
      {
        frequency: item.frequency,
        dayOfMonth: item.dayOfMonth ?? 1,
        dateRule: item.dateRule,
        businessDayOffset: item.businessDayOffset,
        nextDueDate: item.nextDueDate,
        isActive: item.isActive,
      },
      ym
    );
    return item.amount * dates.length;
  }
  return toMonthlyEquivalent(item.amount, item.frequency);
}

function addMonthsYm(startYm: string, offset: number): string {
  const [yStr, mStr] = startYm.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const total = y * 12 + (m - 1) + offset;
  const outY = Math.floor(total / 12);
  const outM = (total % 12) + 1;
  return `${outY}-${String(outM).padStart(2, '0')}`;
}

export function forecastCashFlow(params: {
  startingLiquidBalance: number;
  recurringItems: ForecastRecurringInput[];
  activeLoans: ForecastLoanInput[];
  monthlyGoalContributions: number;
  averageDiscretionaryExpenses?: number;
  months?: number;
  startMonth?: string;
}): CashFlowForecastResult {
  const horizon = Math.min(24, Math.max(1, Math.round(params.months ?? 6)));
  const now = new Date();
  const baseYm =
    params.startMonth ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const discretionary = Math.max(0, Math.round(params.averageDiscretionaryExpenses ?? 0));
  const goalContributions = Math.max(0, Math.round(params.monthlyGoalContributions));

  const loanStates = params.activeLoans
    .filter((l) => l.currentBalance > 0)
    .map((l) => ({
      balance: Math.round(l.currentBalance),
      apr: Math.max(0, l.apr),
      minPayment: Math.max(0, Math.round(l.minimumPayment)),
    }));

  let liquidBalance = Math.round(params.startingLiquidBalance);
  let lowestBalance = liquidBalance;
  let lowestBalanceMonth = baseYm;
  let negativeMonthsCount = 0;

  const points: ForecastMonthPoint[] = [];

  for (let i = 1; i <= horizon; i++) {
    const ym = addMonthsYm(baseYm, i);

    const recurringIncome = params.recurringItems
      .filter((r) => r.isActive && r.type === 'income')
      .reduce((s, r) => s + getRecurringAmountForMonth(r, ym), 0);

    const recurringExpenses = params.recurringItems
      .filter((r) => r.isActive && r.type === 'expense')
      .reduce((s, r) => s + getRecurringAmountForMonth(r, ym), 0);

    let loanPaymentThisMonth = 0;
    for (const loan of loanStates) {
      if (loan.balance <= 0) continue;
      const monthlyRate = loan.apr / 100 / 12;
      const interest = monthlyRate === 0 ? 0 : Math.round(loan.balance * monthlyRate);
      const due = loan.balance + interest;
      const payment = Math.min(due, loan.minPayment);
      loan.balance = Math.max(0, due - payment);
      loanPaymentThisMonth += payment;
    }

    const projectedExpenses = recurringExpenses + discretionary;
    const netCashFlow =
      recurringIncome - projectedExpenses - loanPaymentThisMonth - goalContributions;
    liquidBalance += netCashFlow;

    if (liquidBalance < lowestBalance) {
      lowestBalance = liquidBalance;
      lowestBalanceMonth = ym;
    }
    if (liquidBalance < 0) {
      negativeMonthsCount++;
    }

    const remainingDebtBalance = loanStates.reduce((s, l) => s + l.balance, 0);

    points.push({
      monthOffset: i,
      month: ym,
      projectedIncome: recurringIncome,
      projectedExpenses,
      projectedLoanPayments: loanPaymentThisMonth,
      projectedGoalContributions: goalContributions,
      netCashFlow,
      endingLiquidBalance: liquidBalance,
      remainingDebtBalance,
    });
  }

  return {
    points,
    lowestBalance,
    lowestBalanceMonth,
    negativeMonthsCount,
    endingBalance: liquidBalance,
  };
}
