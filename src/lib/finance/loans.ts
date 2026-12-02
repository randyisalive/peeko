export interface LoanInput {
  id: number;
  name: string;
  currentBalance: number; // integer minor units
  apr: number; // annual percentage rate, e.g. 6.5 for 6.5%
  minimumPayment: number; // integer minor units
}

export interface AmortizationRow {
  month: number;
  date: string; // YYYY-MM
  beginningBalance: number;
  payment: number;
  principal: number;
  interest: number;
  endingBalance: number;
}

export interface AmortizationResult {
  schedule: AmortizationRow[];
  monthsToPayoff: number;
  totalInterestRemaining: number;
  totalPaid: number;
  projectedPayoffDate: string | null;
  neverPaysOff: boolean;
}

export interface PayoffTimelinePoint {
  month: number;
  date: string;
  totalRemainingBalance: number;
  cumulativeInterestPaid: number;
}

export interface LoanPayoffSummary {
  loanId: number;
  name: string;
  apr: number;
  startingBalance: number;
  payoffMonth: number | null;
  payoffDate: string | null;
  totalInterestPaid: number;
}

export interface DebtSimulationResult {
  strategy: 'baseline' | 'avalanche' | 'snowball';
  monthsToPayoff: number;
  projectedPayoffDate: string | null;
  totalInterestPaid: number;
  totalPaid: number;
  neverPaysOff: boolean;
  payoffOrder: LoanPayoffSummary[];
  timeline: PayoffTimelinePoint[];
}

export interface StrategyComparisonResult {
  baseline: DebtSimulationResult;
  avalanche: DebtSimulationResult;
  snowball: DebtSimulationResult;
  avalancheSavings: {
    interestSaved: number;
    monthsSaved: number;
  };
  snowballSavings: {
    interestSaved: number;
    monthsSaved: number;
  };
}

const MAX_MONTHS = 600; // 50-year safety cap

function addMonthsToYearMonth(startYearMonth: string, offset: number): string {
  const [yStr, mStr] = startYearMonth.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const totalMonths = y * 12 + (m - 1) + offset;
  const outYear = Math.floor(totalMonths / 12);
  const outMonth = (totalMonths % 12) + 1;
  return `${outYear}-${String(outMonth).padStart(2, '0')}`;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function calculateAmortizationSchedule(params: {
  currentBalance: number;
  apr: number;
  minimumPayment: number;
  extraMonthlyPayment?: number;
  startDate?: string; // YYYY-MM
}): AmortizationResult {
  const initialBalance = Math.max(0, Math.round(params.currentBalance));
  const monthlyRate = Math.max(0, params.apr) / 100 / 12;
  const plannedPayment = Math.max(0, Math.round(params.minimumPayment)) + Math.max(0, Math.round(params.extraMonthlyPayment ?? 0));
  const startMonth = params.startDate?.slice(0, 7) || getCurrentYearMonth();

  if (initialBalance === 0) {
    return {
      schedule: [],
      monthsToPayoff: 0,
      totalInterestRemaining: 0,
      totalPaid: 0,
      projectedPayoffDate: startMonth,
      neverPaysOff: false,
    };
  }

  const firstMonthInterest = Math.round(initialBalance * monthlyRate);
  if (plannedPayment <= 0 || (monthlyRate > 0 && plannedPayment <= firstMonthInterest)) {
    return {
      schedule: [],
      monthsToPayoff: MAX_MONTHS,
      totalInterestRemaining: 0,
      totalPaid: 0,
      projectedPayoffDate: null,
      neverPaysOff: true,
    };
  }

  const schedule: AmortizationRow[] = [];
  let balance = initialBalance;
  let totalInterestRemaining = 0;
  let totalPaid = 0;

  for (let month = 1; month <= MAX_MONTHS && balance > 0; month++) {
    const beginningBalance = balance;
    const interest = monthlyRate === 0 ? 0 : Math.round(beginningBalance * monthlyRate);
    const totalDue = beginningBalance + interest;
    const payment = Math.min(totalDue, plannedPayment);
    const principal = Math.max(0, payment - interest);
    const endingBalance = Math.max(0, beginningBalance - principal);

    totalInterestRemaining += interest;
    totalPaid += payment;
    balance = endingBalance;

    schedule.push({
      month,
      date: addMonthsToYearMonth(startMonth, month),
      beginningBalance,
      payment,
      principal,
      interest,
      endingBalance,
    });
  }

  const neverPaysOff = balance > 0;
  const monthsToPayoff = schedule.length;
  const projectedPayoffDate = neverPaysOff ? null : schedule[schedule.length - 1]?.date ?? startMonth;

  return {
    schedule,
    monthsToPayoff,
    totalInterestRemaining,
    totalPaid,
    projectedPayoffDate,
    neverPaysOff,
  };
}

/**
 * Multi-loan debt payoff simulator supporting baseline (no rollover),
 * Debt Avalanche (highest APR first with payment rollover), and
 * Debt Snowball (lowest balance first with payment rollover).
 */
export function simulateDebtPayoff(
  loans: LoanInput[],
  extraMonthlyPayment: number,
  strategy: 'baseline' | 'avalanche' | 'snowball',
  startDate?: string
): DebtSimulationResult {
  const startMonth = startDate?.slice(0, 7) || getCurrentYearMonth();
  const activeLoans = loans
    .filter((l) => l.currentBalance > 0)
    .map((l) => ({
      id: l.id,
      name: l.name,
      apr: Math.max(0, l.apr),
      startingBalance: Math.round(l.currentBalance),
      balance: Math.round(l.currentBalance),
      minimumPayment: Math.max(0, Math.round(l.minimumPayment)),
      totalInterestPaid: 0,
      payoffMonth: null as number | null,
      payoffDate: null as string | null,
    }));

  if (activeLoans.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      projectedPayoffDate: startMonth,
      totalInterestPaid: 0,
      totalPaid: 0,
      neverPaysOff: false,
      payoffOrder: [],
      timeline: [{ month: 0, date: startMonth, totalRemainingBalance: 0, cumulativeInterestPaid: 0 }],
    };
  }

  const extraPool = strategy === 'baseline' ? 0 : Math.max(0, Math.round(extraMonthlyPayment));

  const sortByPriority = (a: (typeof activeLoans)[number], b: (typeof activeLoans)[number]) => {
    if (strategy === 'avalanche') {
      if (b.apr !== a.apr) return b.apr - a.apr;
      return a.balance - b.balance;
    }
    if (strategy === 'snowball') {
      if (a.balance !== b.balance) return a.balance - b.balance;
      return b.apr - a.apr;
    }
    return a.id - b.id;
  };

  const timeline: PayoffTimelinePoint[] = [
    {
      month: 0,
      date: startMonth,
      totalRemainingBalance: activeLoans.reduce((s, l) => s + l.balance, 0),
      cumulativeInterestPaid: 0,
    },
  ];

  let totalInterestPaid = 0;
  let totalPaid = 0;
  let month = 0;

  // Compute total committed monthly debt budget for rollover strategies
  const totalMinimums = activeLoans.reduce((s, l) => s + l.minimumPayment, 0);
  const committedMonthlyBudget = totalMinimums + extraPool;

  // Quick guard for baseline or zero-budget stalls
  if (committedMonthlyBudget <= 0) {
    return {
      strategy,
      monthsToPayoff: MAX_MONTHS,
      projectedPayoffDate: null,
      totalInterestPaid: 0,
      totalPaid: 0,
      neverPaysOff: true,
      payoffOrder: activeLoans.map((l) => ({
        loanId: l.id,
        name: l.name,
        apr: l.apr,
        startingBalance: l.startingBalance,
        payoffMonth: null,
        payoffDate: null,
        totalInterestPaid: 0,
      })),
      timeline,
    };
  }

  while (activeLoans.some((l) => l.balance > 0) && month < MAX_MONTHS) {
    month++;
    const currentDate = addMonthsToYearMonth(startMonth, month);

    // 1. Accrue monthly interest for all remaining balances
    for (const loan of activeLoans) {
      if (loan.balance <= 0) continue;
      const monthlyRate = loan.apr / 100 / 12;
      const interest = monthlyRate === 0 ? 0 : Math.round(loan.balance * monthlyRate);
      loan.balance += interest;
      loan.totalInterestPaid += interest;
      totalInterestPaid += interest;
    }

    // 2. Pay minimum payments first on all active loans
    let availableExtra = extraPool;
    if (strategy !== 'baseline') {
      // Rollover: freed minimum payments from already paid-off loans join availableExtra
      const remainingMinSum = activeLoans
        .filter((l) => l.balance > 0)
        .reduce((s, l) => s + l.minimumPayment, 0);
      availableExtra = committedMonthlyBudget - remainingMinSum;
    }

    for (const loan of activeLoans) {
      if (loan.balance <= 0) continue;
      const minPay = Math.min(loan.balance, loan.minimumPayment);
      loan.balance -= minPay;
      totalPaid += minPay;
      // If minimum payment was less than loan.minimumPayment because loan finished, leftover goes to extra
      if (strategy !== 'baseline' && minPay < loan.minimumPayment) {
        availableExtra += loan.minimumPayment - minPay;
      }
      if (loan.balance === 0 && loan.payoffMonth === null) {
        loan.payoffMonth = month;
        loan.payoffDate = currentDate;
      }
    }

    // 3. Apply extra/rollover pool in priority order
    if (strategy !== 'baseline' && availableExtra > 0) {
      const prioritized = activeLoans.filter((l) => l.balance > 0).sort(sortByPriority);
      for (const loan of prioritized) {
        if (availableExtra <= 0) break;
        const extraPay = Math.min(loan.balance, availableExtra);
        loan.balance -= extraPay;
        availableExtra -= extraPay;
        totalPaid += extraPay;
        if (loan.balance === 0 && loan.payoffMonth === null) {
          loan.payoffMonth = month;
          loan.payoffDate = currentDate;
        }
      }
    }

    const totalRemainingBalance = activeLoans.reduce((s, l) => s + l.balance, 0);
    timeline.push({
      month,
      date: currentDate,
      totalRemainingBalance,
      cumulativeInterestPaid: totalInterestPaid,
    });

    // Guard against negative amortization infinite stalls
    if (month > 1) {
      const prev = timeline[timeline.length - 2].totalRemainingBalance;
      const curr = totalRemainingBalance;
      if (curr > prev && month >= 24) {
        break;
      }
    }
  }

  const neverPaysOff = activeLoans.some((l) => l.balance > 0);
  const payoffOrder: LoanPayoffSummary[] = [...activeLoans]
    .sort((a, b) => (a.payoffMonth ?? 9999) - (b.payoffMonth ?? 9999))
    .map((l) => ({
      loanId: l.id,
      name: l.name,
      apr: l.apr,
      startingBalance: l.startingBalance,
      payoffMonth: l.payoffMonth,
      payoffDate: l.payoffDate,
      totalInterestPaid: l.totalInterestPaid,
    }));

  return {
    strategy,
    monthsToPayoff: month,
    projectedPayoffDate: neverPaysOff ? null : addMonthsToYearMonth(startMonth, month),
    totalInterestPaid,
    totalPaid,
    neverPaysOff,
    payoffOrder,
    timeline,
  };
}

export function compareDebtStrategies(
  loans: LoanInput[],
  extraMonthlyPayment: number,
  startDate?: string
): StrategyComparisonResult {
  const baseline = simulateDebtPayoff(loans, 0, 'baseline', startDate);
  const avalanche = simulateDebtPayoff(loans, extraMonthlyPayment, 'avalanche', startDate);
  const snowball = simulateDebtPayoff(loans, extraMonthlyPayment, 'snowball', startDate);

  return {
    baseline,
    avalanche,
    snowball,
    avalancheSavings: {
      interestSaved: Math.max(0, baseline.totalInterestPaid - avalanche.totalInterestPaid),
      monthsSaved: Math.max(0, baseline.monthsToPayoff - avalanche.monthsToPayoff),
    },
    snowballSavings: {
      interestSaved: Math.max(0, baseline.totalInterestPaid - snowball.totalInterestPaid),
      monthsSaved: Math.max(0, baseline.monthsToPayoff - snowball.monthsToPayoff),
    },
  };
}

/**
 * Computes a loan's paid-off percentage (0..100, 1 decimal).
 * Uses the greater of `originalPrincipal` and `(currentBalance + linkedPaymentsTotal)`
 * as the effective starting balance so partial payments register progress even when
 * `originalPrincipal` was entered smaller than the initial balance.
 */
export function calculateLoanPaidOffPct(params: {
  originalPrincipal: number;
  currentBalance: number;
  linkedPaymentsTotal?: number;
}): number {
  const current = Math.max(0, Math.round(params.currentBalance));
  if (current === 0) return 100;
  const original = Math.max(0, Math.round(params.originalPrincipal));
  const linkedPaid = Math.max(0, Math.round(params.linkedPaymentsTotal ?? 0));
  const effectiveTotal = Math.max(original, current + linkedPaid);
  if (effectiveTotal <= 0) return 100;
  const paid = Math.max(0, effectiveTotal - current);
  return Math.min(100, Math.max(0, Math.round((paid / effectiveTotal) * 1000) / 10));
}
