import { fromMinor, getCurrencyConfig } from '@/lib/finance/currency';
import { getCurrentYearMonth, getMonthlyDashboardData } from '@/lib/finance/dashboard-service';

export interface SanitizedFinancialSummary {
  period: string;
  currency: string;
  currencySymbol: string;
  note: string;
  cashFlow: {
    actualIncome: number;
    expectedMonthlyIncome: number;
    pendingIncome: number;
    surplusIncome: number;
    projectedMonthlyIncome: number;
    incomeRecognitionMode: string;
    totalExpenses: number;
    loanPaymentsMade: number;
    savingsTransfersMade: number;
    netCashFlow: number;
    projectedNetCashFlow: number;
    savingsRatePct: number;
    projectedSavingsRatePct: number;
  };
  incomePlan: {
    mode: string;
    expected: number;
    received: number;
    pending: number;
    surplus: number;
    recognized: number;
    nextPaydayDate: string | null;
    daysUntilNextPayday: number | null;
    overdueCount: number;
  };
  monthlyPlan: {
    maxSpendingMonthly: number;
    maxSpendingWeekly: number;
    maxSpendingDaily: number;
    totalCommitments: number;
    fixedBillsTotal: number;
    loansTotal: number;
    goalsTotal: number;
    bufferMinor: number;
    extraSavingsMinor: number;
    extraDebtMinor: number;
    cashGapAmount: number;
    avgDiscretionary3Months: number;
    unallocatedOrDeficit: number;
  };
  monthOverMonthVariance: {
    previousPeriod: string;
    previousIncome: number;
    incomeDelta: number;
    incomeDeltaPct: number;
    previousExpenses: number;
    expensesDelta: number;
    expensesDeltaPct: number;
    netCashFlowDelta: number;
    biggestCategoryShifts: Array<{
      categoryId: number;
      category: string;
      previousSpent: number;
      currentSpent: number;
      delta: number;
      deltaPct: number;
    }>;
  };
  safeToSpend: {
    monthlyDiscretionaryBudget: number;
    spentDiscretionarySoFar: number;
    remainingMonthly: number;
    remainingWeekly: number;
    remainingDaily: number;
    daysRemainingInMonth: number;
    status: string;
  };
  budgetFrameworkComparison: {
    needs: { actual: number; actualPct: number; targetPct: number };
    wants: { actual: number; actualPct: number; targetPct: number };
    savingsAndDebt: { actual: number; actualPct: number; targetPct: number };
  };
  spendingByCategory: Array<{
    categoryId: number;
    category: string;
    bucket: string;
    isFixed: boolean;
    spent: number;
    monthlyBudget: number;
    pctUsed: number;
  }>;
  activeLoans: Array<{
    name: string;
    loanType: string;
    currentBalance: number;
    aprPct: number;
    minimumMonthlyPayment: number;
    dueDay: number;
  }>;
  savingsGoals: Array<{
    name: string;
    category: string;
    currentAmount: number;
    targetAmount: number;
    progressPct: number;
    targetDate: string | null;
    plannedMonthlyContribution: number;
    requiredMonthlyContribution: number | null;
  }>;
  emergencyFund: {
    liquidSavings: number;
    targetAmount: number;
    monthsCovered: number;
    shortfall: number;
    status: string;
  };
  netWorthAndDti: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
    debtToIncomePct: number;
    dtiBand: string;
  };
}

function getPreviousMonthYm(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const total = y * 12 + (m - 1) - 1;
  const py = Math.floor(total / 12);
  const pm = (total % 12) + 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

/**
 * Builds a privacy-sanitized, compact JSON financial summary for 9Router,
 * including month-over-month variance deltas.
 */
export async function buildFinancialSummaryForMonth(userId: string, month?: string): Promise<{
  summary: SanitizedFinancialSummary;
  estimatedTokens: number;
  previousCategorySpending: ReadonlyMap<number, number>;
}> {
  const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : getCurrentYearMonth();
  const prevMonth = getPreviousMonthYm(targetMonth);

  const [data, prevData] = await Promise.all([
    getMonthlyDashboardData(userId, targetMonth),
    getMonthlyDashboardData(userId, prevMonth),
  ]);

  const curr = getCurrencyConfig(data.currency);

  const currInc = fromMinor(data.cashFlow.monthlyIncome);
  const prevInc = fromMinor(prevData.cashFlow.monthlyIncome);
  const incomeDelta = Math.round((currInc - prevInc) * 100) / 100;
  const incomeDeltaPct = prevInc > 0 ? Math.round(((currInc - prevInc) / prevInc) * 1000) / 10 : 0;

  const currExp = fromMinor(data.cashFlow.monthlyExpenses);
  const prevExp = fromMinor(prevData.cashFlow.monthlyExpenses);
  const expensesDelta = Math.round((currExp - prevExp) * 100) / 100;
  const expensesDeltaPct =
    prevExp > 0 ? Math.round(((currExp - prevExp) / prevExp) * 1000) / 10 : 0;

  const prevCatMap = new Map(
    prevData.categoryBreakdown.map((c) => [c.categoryId, fromMinor(c.spent)])
  );
  const biggestCategoryShifts = data.categoryBreakdown
    .map((c) => {
      const currentSpent = fromMinor(c.spent);
      const previousSpent = prevCatMap.get(c.categoryId) ?? 0;
      const delta = Math.round((currentSpent - previousSpent) * 100) / 100;
      const deltaPct =
        previousSpent > 0 ? Math.round(((currentSpent - previousSpent) / previousSpent) * 1000) / 10 : 0;
      return {
        categoryId: c.categoryId,
        category: c.name,
        previousSpent,
        currentSpent,
        delta,
        deltaPct,
      };
    })
    .filter((s) => Math.abs(s.delta) > 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 5);

  const summary: SanitizedFinancialSummary = {
    period: data.month,
    currency: curr.code,
    currencySymbol: curr.symbol,
    note: `All monetary values are expressed in ${curr.code} major units.`,
    cashFlow: {
      actualIncome: currInc,
      expectedMonthlyIncome: fromMinor(data.cashFlow.expectedMonthlyIncome),
      pendingIncome: fromMinor(data.cashFlow.pendingIncome),
      surplusIncome: fromMinor(data.cashFlow.surplusIncome),
      projectedMonthlyIncome: fromMinor(data.cashFlow.effectiveMonthlyIncome),
      incomeRecognitionMode: data.cashFlow.incomeRecognitionMode,
      totalExpenses: currExp,
      loanPaymentsMade: fromMinor(data.cashFlow.monthlyLoanPaymentsActual),
      savingsTransfersMade: fromMinor(data.cashFlow.monthlySavingsTransfers),
      netCashFlow: fromMinor(data.cashFlow.netSavings),
      projectedNetCashFlow: fromMinor(data.cashFlow.projectedNetSavings),
      savingsRatePct: data.cashFlow.savingsRate,
      projectedSavingsRatePct: data.cashFlow.projectedSavingsRate,
    },
    incomePlan: {
      mode: data.incomePlan.mode,
      expected: fromMinor(data.incomePlan.expected),
      received: fromMinor(data.incomePlan.received),
      pending: fromMinor(data.incomePlan.pending),
      surplus: fromMinor(data.incomePlan.surplus),
      recognized: fromMinor(data.incomePlan.recognized),
      nextPaydayDate: data.incomePlan.nextPayday?.date ?? null,
      daysUntilNextPayday: data.incomePlan.nextPayday?.daysUntil ?? null,
      overdueCount: data.incomePlan.overdueSources.length,
    },
    monthlyPlan: {
      maxSpendingMonthly: fromMinor(data.monthlyPlan.maxSpendingMonthly),
      maxSpendingWeekly: fromMinor(data.monthlyPlan.maxSpendingWeekly),
      maxSpendingDaily: fromMinor(data.monthlyPlan.maxSpendingDaily),
      totalCommitments: fromMinor(data.monthlyPlan.commitments.totalCommitments),
      fixedBillsTotal: fromMinor(data.monthlyPlan.commitments.fixedBillsTotal),
      loansTotal: fromMinor(data.monthlyPlan.commitments.loansTotal),
      goalsTotal: fromMinor(data.monthlyPlan.commitments.goalsTotal),
      bufferMinor: fromMinor(data.monthlyPlan.commitments.bufferMinor),
      extraSavingsMinor: fromMinor(data.monthlyPlan.commitments.extraSavingsMinor),
      extraDebtMinor: fromMinor(data.monthlyPlan.commitments.extraDebtMinor),
      cashGapAmount: fromMinor(data.monthlyPlan.cashGap.cashGapAmount),
      avgDiscretionary3Months: fromMinor(data.monthlyPlan.realityCheck.avgDiscretionary3Months),
      unallocatedOrDeficit: fromMinor(data.monthlyPlan.allocation.unallocatedOrDeficit),
    },
    monthOverMonthVariance: {
      previousPeriod: prevMonth,
      previousIncome: prevInc,
      incomeDelta,
      incomeDeltaPct,
      previousExpenses: prevExp,
      expensesDelta,
      expensesDeltaPct,
      netCashFlowDelta:
        Math.round((fromMinor(data.cashFlow.netSavings) - fromMinor(prevData.cashFlow.netSavings)) * 100) /
        100,
      biggestCategoryShifts,
    },
    safeToSpend: {
      monthlyDiscretionaryBudget: fromMinor(data.safeToSpend.monthlyDiscretionaryBudget),
      spentDiscretionarySoFar: fromMinor(data.safeToSpend.spentSoFar),
      remainingMonthly: fromMinor(data.safeToSpend.remainingMonthly),
      remainingWeekly: fromMinor(data.safeToSpend.remainingWeekly),
      remainingDaily: fromMinor(data.safeToSpend.remainingDaily),
      daysRemainingInMonth: data.safeToSpend.daysRemainingInMonth,
      status: data.safeToSpend.status,
    },
    budgetFrameworkComparison: {
      needs: {
        actual: fromMinor(data.budgetSplit.needs.amount),
        actualPct: data.budgetSplit.needs.actualPct,
        targetPct: data.budgetSplit.needs.targetPct,
      },
      wants: {
        actual: fromMinor(data.budgetSplit.wants.amount),
        actualPct: data.budgetSplit.wants.actualPct,
        targetPct: data.budgetSplit.wants.targetPct,
      },
      savingsAndDebt: {
        actual: fromMinor(data.budgetSplit.savings.amount),
        actualPct: data.budgetSplit.savings.actualPct,
        targetPct: data.budgetSplit.savings.targetPct,
      },
    },
    spendingByCategory: data.categoryBreakdown.map((c) => ({
      categoryId: c.categoryId,
      category: c.name,
      bucket: c.bucket,
      isFixed: c.isFixed,
      spent: fromMinor(c.spent),
      monthlyBudget: fromMinor(c.budget),
      pctUsed: c.pctUsed,
    })),
    activeLoans: data.loans.map((l) => ({
      name: l.name,
      loanType: l.loanType,
      currentBalance: fromMinor(l.currentBalance),
      aprPct: l.apr,
      minimumMonthlyPayment: fromMinor(l.minimumPayment),
      dueDay: l.dueDay,
    })),
    savingsGoals: data.goals.map((g) => ({
      name: g.name,
      category: g.category,
      currentAmount: fromMinor(g.currentAmount),
      targetAmount: fromMinor(g.targetAmount),
      progressPct: g.progressPct,
      targetDate: g.targetDate ?? null,
      plannedMonthlyContribution: fromMinor(g.monthlyContribution),
      requiredMonthlyContribution:
        g.requiredMonthlyContribution !== null ? fromMinor(g.requiredMonthlyContribution) : null,
    })),
    emergencyFund: {
      liquidSavings: fromMinor(data.netWorth.liquidSavings),
      targetAmount: fromMinor(data.emergencyFund.targetAmount),
      monthsCovered: data.emergencyFund.monthsCovered,
      shortfall: fromMinor(data.emergencyFund.shortfall),
      status: data.emergencyFund.status,
    },
    netWorthAndDti: {
      totalAssets: fromMinor(data.netWorth.totalAssets),
      totalLiabilities: fromMinor(data.netWorth.totalLiabilities),
      netWorth: fromMinor(data.netWorth.netWorth),
      debtToIncomePct: data.dti.ratioPct,
      dtiBand: data.dti.band,
    },
  };

  const jsonLen = JSON.stringify(summary).length;
  const estimatedTokens = Math.ceil(jsonLen / 4);

  return { summary, estimatedTokens, previousCategorySpending: prevCatMap };
}
