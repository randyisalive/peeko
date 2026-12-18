export interface SafeToSpendInput {
  /** Total monthly income in integer minor units */
  monthlyIncome: number;
  /** Total monthly fixed bills / obligations in integer minor units */
  fixedBills: number;
  /** Total minimum monthly loan payments in integer minor units */
  minimumLoanPayments: number;
  /** Planned monthly savings / sinking fund contributions in integer minor units */
  savingsTargets: number;
  /** Discretionary spending already spent this month (excluding fixed bills & loan minimums) */
  spentSoFar: number;
  /** Optional extra monthly buffer / extra savings / extra debt commitments in minor units */
  extraCommitments?: number;
  /** Days remaining in the selected month (inclusive of today; >= 1) */
  daysRemainingInMonth: number;
}

export type SafeToSpendStatus = 'healthy' | 'tight' | 'overspent';

export interface SafeToSpendResult {
  monthlyIncome: number;
  fixedBills: number;
  minimumLoanPayments: number;
  savingsTargets: number;
  extraCommitments: number;
  spentSoFar: number;
  monthlyDiscretionaryBudget: number;
  remainingMonthly: number;
  remainingWeekly: number;
  remainingDaily: number;
  usedPct: number;
  daysRemainingInMonth: number;
  status: SafeToSpendStatus;
}

/**
 * Computes Safe-to-Spend allowances:
 * Monthly Discretionary Budget = Monthly Income - Fixed Bills - Minimum Loan Payments - Savings Targets
 * Remaining Monthly = Monthly Discretionary Budget - Discretionary Spent So Far
 */
export function calculateSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const monthlyIncome = Math.round(input.monthlyIncome);
  const fixedBills = Math.round(input.fixedBills);
  const minimumLoanPayments = Math.round(input.minimumLoanPayments);
  const savingsTargets = Math.round(input.savingsTargets);
  const extraCommitments = Math.max(0, Math.round(input.extraCommitments ?? 0));
  const spentSoFar = Math.round(input.spentSoFar);
  const safeDays = Math.max(1, Math.round(input.daysRemainingInMonth));

  const monthlyDiscretionaryBudget =
    monthlyIncome - fixedBills - minimumLoanPayments - savingsTargets - extraCommitments;

  const remainingMonthly = monthlyDiscretionaryBudget - spentSoFar;
  const remainingDaily = Math.trunc(remainingMonthly / safeDays);
  const remainingWeekly =
    safeDays <= 7
      ? remainingMonthly
      : Math.trunc(remainingMonthly / (safeDays / 7));

  let usedPct = 0;
  if (monthlyDiscretionaryBudget > 0) {
    usedPct = Math.round((spentSoFar / monthlyDiscretionaryBudget) * 1000) / 10;
  } else if (spentSoFar > 0) {
    usedPct = 100;
  }

  let status: SafeToSpendStatus = 'healthy';
  if (remainingMonthly < 0) {
    status = 'overspent';
  } else if (
    monthlyDiscretionaryBudget > 0 &&
    remainingMonthly / monthlyDiscretionaryBudget < 0.2
  ) {
    status = 'tight';
  } else if (monthlyDiscretionaryBudget <= 0 && monthlyIncome > 0) {
    status = 'tight';
  }

  return {
    monthlyIncome,
    fixedBills,
    minimumLoanPayments,
    savingsTargets,
    extraCommitments,
    spentSoFar,
    monthlyDiscretionaryBudget,
    remainingMonthly,
    remainingWeekly,
    remainingDaily,
    usedPct,
    daysRemainingInMonth: safeDays,
    status,
  };
}
