import { convertToBaseMinor } from './currency';

export type DtiBand = 'excellent' | 'good' | 'caution' | 'high';

export function calculateSavingsRate(income: number, totalOutflow: number): number {
  if (income <= 0) return 0;
  const netSavings = income - totalOutflow;
  return Math.round((netSavings / income) * 1000) / 10;
}

export function calculateDTI(
  monthlyDebtPayments: number,
  monthlyIncome: number
): { ratioPct: number; band: DtiBand } {
  if (monthlyIncome <= 0) {
    return {
      ratioPct: monthlyDebtPayments > 0 ? 100 : 0,
      band: monthlyDebtPayments > 0 ? 'high' : 'excellent',
    };
  }
  const ratioPct = Math.round((Math.max(0, monthlyDebtPayments) / monthlyIncome) * 1000) / 10;
  let band: DtiBand = 'excellent';
  if (ratioPct >= 43) band = 'high';
  else if (ratioPct >= 36) band = 'caution';
  else if (ratioPct >= 20) band = 'good';

  return { ratioPct, band };
}

export function calculateEmergencyFundRunway(
  liquidSavings: number,
  monthlyEssentialExpenses: number,
  targetMonths = 6
): {
  monthsCovered: number;
  targetAmount: number;
  shortfall: number;
  progressPct: number;
  status: 'funded' | 'building' | 'critical';
} {
  const safeLiquid = Math.max(0, Math.round(liquidSavings));
  const safeEssentials = Math.max(0, Math.round(monthlyEssentialExpenses));
  const safeTargetMonths = Math.max(1, Math.round(targetMonths));

  const targetAmount = safeEssentials * safeTargetMonths;
  const shortfall = Math.max(0, targetAmount - safeLiquid);

  const monthsCovered =
    safeEssentials > 0
      ? Math.round((safeLiquid / safeEssentials) * 10) / 10
      : safeLiquid > 0
        ? safeTargetMonths
        : 0;

  const progressPct =
    targetAmount > 0
      ? Math.min(100, Math.round((safeLiquid / targetAmount) * 1000) / 10)
      : safeLiquid > 0
        ? 100
        : 0;

  let status: 'funded' | 'building' | 'critical' = 'building';
  if (monthsCovered >= safeTargetMonths) status = 'funded';
  else if (monthsCovered < 1) status = 'critical';

  return {
    monthsCovered,
    targetAmount,
    shortfall,
    progressPct,
    status,
  };
}

export function calculateGoalProgress(
  goal: {
    targetAmount: number;
    currentAmount: number;
    targetDate?: string | null;
    monthlyContribution?: number;
  },
  now = new Date()
): {
  progressPct: number;
  remainingAmount: number;
  monthsRemaining: number | null;
  requiredMonthlyContribution: number | null;
  onTrack: boolean;
} {
  const target = Math.max(0, Math.round(goal.targetAmount));
  const current = Math.max(0, Math.round(goal.currentAmount));
  const remainingAmount = Math.max(0, target - current);
  const progressPct = target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 100;

  if (!goal.targetDate) {
    return {
      progressPct,
      remainingAmount,
      monthsRemaining: null,
      requiredMonthlyContribution: null,
      onTrack: remainingAmount === 0 || (goal.monthlyContribution ?? 0) > 0,
    };
  }

  const targetDt = new Date(goal.targetDate);
  if (Number.isNaN(targetDt.getTime())) {
    return {
      progressPct,
      remainingAmount,
      monthsRemaining: null,
      requiredMonthlyContribution: null,
      onTrack: remainingAmount === 0,
    };
  }

  const monthDiff =
    (targetDt.getFullYear() - now.getFullYear()) * 12 +
    (targetDt.getMonth() - now.getMonth());
  const monthsRemaining = Math.max(1, monthDiff);
  const requiredMonthlyContribution =
    remainingAmount === 0 ? 0 : Math.ceil(remainingAmount / monthsRemaining);

  const planned = Math.max(0, Math.round(goal.monthlyContribution ?? 0));
  const onTrack = remainingAmount === 0 || planned >= requiredMonthlyContribution;

  return {
    progressPct,
    remainingAmount,
    monthsRemaining: Math.max(0, monthDiff),
    requiredMonthlyContribution,
    onTrack,
  };
}

export function calculateNetWorth(
  accounts: Array<{ type: string; balance: number; isLiquid?: boolean; currency?: string | null }>,
  activeLoans: Array<{ currentBalance: number; loanType?: string }>,
  baseCurrency = 'USD',
  fxRates?: Map<string, number> | Record<string, number>
): {
  totalAssets: number;
  totalLiabilities: number;
  creditCardDebt: number;
  loanDebt: number;
  netWorth: number;
  liquidSavings: number;
} {
  let totalAssets = 0;
  let creditCardDebt = 0;
  let liquidSavings = 0;

  for (const acc of accounts) {
    const bal = convertToBaseMinor(acc.balance, acc.currency, baseCurrency, fxRates);
    if (acc.type === 'credit_card') {
      creditCardDebt += Math.abs(bal);
    } else {
      if (bal >= 0) {
        totalAssets += bal;
        if (acc.isLiquid || acc.type === 'cash' || acc.type === 'checking' || acc.type === 'savings') {
          liquidSavings += bal;
        }
      } else {
        creditCardDebt += Math.abs(bal);
      }
    }
  }

  const loanDebt = activeLoans.reduce(
    (sum, loan) => sum + Math.max(0, Math.round(loan.currentBalance)),
    0
  );
  const totalLiabilities = creditCardDebt + loanDebt;
  const netWorth = totalAssets - totalLiabilities;

  return {
    totalAssets,
    totalLiabilities,
    creditCardDebt,
    loanDebt,
    netWorth,
    liquidSavings,
  };
}

export function calculateBudgetSplit(
  income: number,
  needs: number,
  wants: number,
  savingsAndDebt: number,
  targets = { needs: 50, wants: 30, savings: 20 }
) {
  const safeIncome = Math.max(0, income);
  const pct = (val: number) =>
    safeIncome > 0 ? Math.round((Math.max(0, val) / safeIncome) * 1000) / 10 : 0;

  return {
    needs: { amount: needs, actualPct: pct(needs), targetPct: targets.needs },
    wants: { amount: wants, actualPct: pct(wants), targetPct: targets.wants },
    savings: { amount: savingsAndDebt, actualPct: pct(savingsAndDebt), targetPct: targets.savings },
  };
}

export interface CreditCardUtilizationItem {
  accountId: number;
  name: string;
  balance: number;
  creditLimit: number;
  utilizationPct: number;
  statementClosingDay: number | null;
  paymentDueDay: number | null;
  status: 'healthy' | 'warning' | 'critical';
}

export function calculateCreditUtilization(
  accounts: Array<{
    id: number;
    name: string;
    type: string;
    balance: number;
    creditLimit?: number;
    statementClosingDay?: number | null;
    paymentDueDay?: number | null;
    currency?: string | null;
  }>,
  baseCurrency = 'USD',
  fxRates?: Map<string, number> | Record<string, number>
): {
  cards: CreditCardUtilizationItem[];
  totalBalance: number;
  totalLimit: number;
  overallPct: number;
  overallStatus: 'healthy' | 'warning' | 'critical';
} {
  const ccAccounts = accounts.filter((a) => a.type === 'credit_card');
  let totalBalance = 0;
  let totalLimit = 0;

  const cards: CreditCardUtilizationItem[] = ccAccounts.map((c) => {
    const balance = Math.abs(convertToBaseMinor(c.balance, c.currency, baseCurrency, fxRates));
    const creditLimit = Math.max(
      0,
      convertToBaseMinor(c.creditLimit ?? 0, c.currency, baseCurrency, fxRates)
    );
    const utilizationPct =
      creditLimit > 0 ? Math.round((balance / creditLimit) * 1000) / 10 : 0;
    const status: 'healthy' | 'warning' | 'critical' =
      utilizationPct >= 70 ? 'critical' : utilizationPct >= 30 ? 'warning' : 'healthy';

    totalBalance += balance;
    totalLimit += creditLimit;

    return {
      accountId: c.id,
      name: c.name,
      balance,
      creditLimit,
      utilizationPct,
      statementClosingDay: c.statementClosingDay ?? null,
      paymentDueDay: c.paymentDueDay ?? null,
      status,
    };
  });

  const overallPct = totalLimit > 0 ? Math.round((totalBalance / totalLimit) * 1000) / 10 : 0;
  const overallStatus: 'healthy' | 'warning' | 'critical' =
    overallPct >= 70 ? 'critical' : overallPct >= 30 ? 'warning' : 'healthy';

  return { cards, totalBalance, totalLimit, overallPct, overallStatus };
}

export interface PortfolioAllocationItem {
  assetClass: string;
  marketValue: number;
  costBasis: number;
  actualPct: number;
  targetPct: number;
  driftPct: number;
}

export function calculatePortfolioSummary(
  holdingsList: Array<{
    assetClass: string;
    costBasis: number;
    marketValue: number;
    targetAllocationPct?: number;
    currency?: string | null;
  }>,
  baseCurrency = 'USD',
  fxRates?: Map<string, number> | Record<string, number>
) {
  let totalCostBasis = 0;
  let totalMarketValue = 0;

  const classMap = new Map<
    string,
    { marketValue: number; costBasis: number; targetPct: number }
  >();

  for (const h of holdingsList) {
    const mv = Math.max(0, convertToBaseMinor(h.marketValue, h.currency, baseCurrency, fxRates));
    const cb = Math.max(0, convertToBaseMinor(h.costBasis, h.currency, baseCurrency, fxRates));
    totalMarketValue += mv;
    totalCostBasis += cb;

    const existing = classMap.get(h.assetClass) ?? {
      marketValue: 0,
      costBasis: 0,
      targetPct: 0,
    };
    existing.marketValue += mv;
    existing.costBasis += cb;
    existing.targetPct += h.targetAllocationPct ?? 0;
    classMap.set(h.assetClass, existing);
  }

  const unrealizedGain = totalMarketValue - totalCostBasis;
  const unrealizedGainPct =
    totalCostBasis > 0 ? Math.round((unrealizedGain / totalCostBasis) * 1000) / 10 : 0;

  const allocationByClass: PortfolioAllocationItem[] = Array.from(classMap.entries())
    .map(([assetClass, vals]) => {
      const actualPct =
        totalMarketValue > 0
          ? Math.round((vals.marketValue / totalMarketValue) * 1000) / 10
          : 0;
      const targetPct = Math.round(vals.targetPct * 10) / 10;
      return {
        assetClass,
        marketValue: vals.marketValue,
        costBasis: vals.costBasis,
        actualPct,
        targetPct,
        driftPct: Math.round((actualPct - targetPct) * 10) / 10,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);

  return {
    totalCostBasis,
    totalMarketValue,
    unrealizedGain,
    unrealizedGainPct,
    allocationByClass,
  };
}
