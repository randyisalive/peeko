import { resolveEffectiveCategoryBudget, shiftYearMonth } from './budget-overrides';
import { calculateSavingsRate } from './metrics';

export interface AnnualReviewTransaction {
  id: number;
  date: string;
  amount: number;
  type: string;
  description: string;
  categoryId: number | null;
  loanId: number | null;
  deletedAt?: string | null;
}

export interface AnnualReviewSplit {
  transactionId: number;
  categoryId: number | null;
  amount: number;
}

export interface AnnualReviewCategory {
  id: number;
  name: string;
  type: string;
  monthlyBudget: number;
  color: string;
}

export interface AnnualReviewBudgetOverride {
  categoryId: number;
  month: string;
  amount: number;
}

export interface AnnualReviewSnapshot {
  month: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}

export interface AnnualReviewInput {
  startDate: string;
  endDate: string;
  compareStartDate: string;
  compareEndDate: string;
  transactions: AnnualReviewTransaction[];
  splits: AnnualReviewSplit[];
  categories: AnnualReviewCategory[];
  budgetOverrides: AnnualReviewBudgetOverride[];
  snapshots: AnnualReviewSnapshot[];
  currentNetWorthMinor: number;
}

export interface PeriodTotalsSummary {
  incomeMinor: number;
  expensesMinor: number;
  netCashFlowMinor: number;
  savingsRatePct: number;
  transactionCount: number;
}

export interface AnnualReviewResult {
  startDate: string;
  endDate: string;
  compareStartDate: string;
  compareEndDate: string;
  current: PeriodTotalsSummary;
  previous: PeriodTotalsSummary;
  deltas: {
    incomeDeltaMinor: number;
    incomeDeltaPct: number | null;
    expensesDeltaMinor: number;
    expensesDeltaPct: number | null;
    netCashFlowDeltaMinor: number;
    savingsRateDeltaPts: number;
  };
  netWorthWaterfall: {
    startingNetWorthMinor: number;
    incomeMinor: number;
    expensesMinor: number;
    debtPaydownMinor: number;
    marketAndFxDeltaMinor: number;
    endingNetWorthMinor: number;
  };
  topMerchants: Array<{
    merchant: string;
    totalMinor: number;
    count: number;
  }>;
  categoryGrowth: Array<{
    categoryId: number | null;
    name: string;
    color: string;
    currentMinor: number;
    previousMinor: number;
    deltaMinor: number;
    growthPct: number | null;
  }>;
  monthlyTrajectory: Array<{
    month: string;
    incomeMinor: number;
    expensesMinor: number;
    netCashFlowMinor: number;
    savingsRatePct: number;
  }>;
  budgetVariance: Array<{
    categoryId: number;
    name: string;
    color: string;
    budgetedMinor: number;
    actualMinor: number;
    varianceMinor: number;
    usedPct: number;
  }>;
}

function enumerateMonths(startYm: string, endYm: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(startYm) || !/^\d{4}-\d{2}$/.test(endYm) || startYm > endYm) {
    return [];
  }
  const months: string[] = [];
  let cursor = startYm;
  for (let i = 0; i < 60 && cursor <= endYm; i++) {
    months.push(cursor);
    cursor = shiftYearMonth(cursor, 1);
  }
  return months;
}

function computePctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function normalizeMerchantKey(desc: string): string {
  return desc.trim().toLowerCase().replace(/\s+/g, ' ');
}

function summarizePeriod(
  txs: AnnualReviewTransaction[],
  splitsByTx: Map<number, AnnualReviewSplit[]>
): {
  summary: PeriodTotalsSummary;
  spendByCategory: Map<number | null, number>;
  debtPaydownMinor: number;
} {
  let incomeMinor = 0;
  let expensesMinor = 0;
  let debtPaydownMinor = 0;
  const spendByCategory = new Map<number | null, number>();

  for (const tx of txs) {
    if (tx.type === 'income') {
      incomeMinor += tx.amount;
    } else if (tx.type === 'expense') {
      expensesMinor += tx.amount;
      if (tx.loanId) {
        debtPaydownMinor += tx.amount;
      }
      const txSplits = splitsByTx.get(tx.id);
      if (txSplits && txSplits.length > 0 && !tx.loanId) {
        for (const sp of txSplits) {
          spendByCategory.set(sp.categoryId, (spendByCategory.get(sp.categoryId) ?? 0) + sp.amount);
        }
      } else {
        spendByCategory.set(tx.categoryId, (spendByCategory.get(tx.categoryId) ?? 0) + tx.amount);
      }
    } else if (tx.type === 'transfer' && tx.loanId) {
      debtPaydownMinor += tx.amount;
    }
  }

  return {
    summary: {
      incomeMinor,
      expensesMinor,
      netCashFlowMinor: incomeMinor - expensesMinor,
      savingsRatePct: calculateSavingsRate(incomeMinor, expensesMinor),
      transactionCount: txs.length,
    },
    spendByCategory,
    debtPaydownMinor,
  };
}

/**
 * Computes comprehensive YoY / YTD / custom-range review metrics, Net Worth waterfall,
 * merchant ranking, category growth, monthly savings trajectory, and budget variance
 * in exact integer minor units.
 */
export function calculateAnnualReview(input: AnnualReviewInput): AnnualReviewResult {
  const activeTxs = input.transactions.filter((t) => !t.deletedAt);
  const splitsByTx = new Map<number, AnnualReviewSplit[]>();
  for (const sp of input.splits) {
    const arr = splitsByTx.get(sp.transactionId) ?? [];
    arr.push(sp);
    splitsByTx.set(sp.transactionId, arr);
  }

  const currentTxs = activeTxs.filter(
    (t) => t.date >= input.startDate && t.date <= input.endDate
  );
  const previousTxs = activeTxs.filter(
    (t) => t.date >= input.compareStartDate && t.date <= input.compareEndDate
  );

  const currentStats = summarizePeriod(currentTxs, splitsByTx);
  const previousStats = summarizePeriod(previousTxs, splitsByTx);

  // Top merchants in current period (expenses only)
  const merchantMap = new Map<string, { merchant: string; totalMinor: number; count: number }>();
  for (const tx of currentTxs) {
    if (tx.type !== 'expense' || tx.amount <= 0) continue;
    const key = normalizeMerchantKey(tx.description);
    if (!key) continue;
    const existing = merchantMap.get(key) ?? {
      merchant: tx.description.trim(),
      totalMinor: 0,
      count: 0,
    };
    existing.totalMinor += tx.amount;
    existing.count += 1;
    merchantMap.set(key, existing);
  }
  const topMerchants = Array.from(merchantMap.values())
    .sort((a, b) => b.totalMinor - a.totalMinor || b.count - a.count)
    .slice(0, 10);

  // Category growth
  const catMap = new Map(input.categories.map((c) => [c.id, c]));
  const allCatIds = new Set<number | null>([
    ...currentStats.spendByCategory.keys(),
    ...previousStats.spendByCategory.keys(),
  ]);
  const categoryGrowth = Array.from(allCatIds)
    .map((catId) => {
      const cat = catId !== null ? catMap.get(catId) : undefined;
      const curr = currentStats.spendByCategory.get(catId) ?? 0;
      const prev = previousStats.spendByCategory.get(catId) ?? 0;
      const deltaMinor = curr - prev;
      return {
        categoryId: catId,
        name: cat?.name ?? 'Uncategorized',
        color: cat?.color ?? '#64748b',
        currentMinor: curr,
        previousMinor: prev,
        deltaMinor,
        growthPct: computePctDelta(curr, prev),
      };
    })
    .filter((c) => c.currentMinor > 0 || c.previousMinor > 0)
    .sort((a, b) => b.deltaMinor - a.deltaMinor || b.currentMinor - a.currentMinor);

  // Monthly trajectory
  const startMonth = input.startDate.slice(0, 7);
  const endMonth = input.endDate.slice(0, 7);
  const months = enumerateMonths(startMonth, endMonth);
  const byMonth = new Map<string, { income: number; expenses: number }>();
  for (const m of months) {
    byMonth.set(m, { income: 0, expenses: 0 });
  }
  for (const tx of currentTxs) {
    const ym = tx.date.slice(0, 7);
    const bucket = byMonth.get(ym);
    if (!bucket) continue;
    if (tx.type === 'income') bucket.income += tx.amount;
    else if (tx.type === 'expense') bucket.expenses += tx.amount;
  }
  const monthlyTrajectory = months.map((month) => {
    const b = byMonth.get(month) ?? { income: 0, expenses: 0 };
    return {
      month,
      incomeMinor: b.income,
      expensesMinor: b.expenses,
      netCashFlowMinor: b.income - b.expenses,
      savingsRatePct: calculateSavingsRate(b.income, b.expenses),
    };
  });

  // Realized vs. budgeted variance across months in range (respecting monthly overrides)
  const overrideMap = new Map<string, number>();
  for (const ov of input.budgetOverrides) {
    overrideMap.set(`${ov.categoryId}:${ov.month}`, ov.amount);
  }
  const budgetVariance = input.categories
    .filter((c) => c.type === 'expense')
    .map((cat) => {
      let budgetedMinor = 0;
      for (const m of months) {
        const ovAmount = overrideMap.get(`${cat.id}:${m}`);
        budgetedMinor += resolveEffectiveCategoryBudget(cat.monthlyBudget, ovAmount);
      }
      const actualMinor = currentStats.spendByCategory.get(cat.id) ?? 0;
      const varianceMinor = budgetedMinor - actualMinor;
      const usedPct =
        budgetedMinor > 0
          ? Math.round((actualMinor / budgetedMinor) * 1000) / 10
          : actualMinor > 0
            ? 100
            : 0;
      return {
        categoryId: cat.id,
        name: cat.name,
        color: cat.color,
        budgetedMinor,
        actualMinor,
        varianceMinor,
        usedPct,
      };
    })
    .filter((b) => b.budgetedMinor > 0 || b.actualMinor > 0)
    .sort((a, b) => b.actualMinor - a.actualMinor);

  // Net worth waterfall
  const sortedSnaps = [...input.snapshots].sort((a, b) => a.month.localeCompare(b.month));
  const prevStartMonth = shiftYearMonth(startMonth, -1);
  const exactPrevSnap = sortedSnaps.find((s) => s.month === prevStartMonth);
  const earlierSnap = [...sortedSnaps].reverse().find((s) => s.month < startMonth);
  const firstInRangeSnap = sortedSnaps.find((s) => s.month >= startMonth && s.month <= endMonth);
  const lastInRangeSnap = [...sortedSnaps]
    .reverse()
    .find((s) => s.month >= startMonth && s.month <= endMonth);

  const endingNetWorthMinor = lastInRangeSnap?.netWorth ?? input.currentNetWorthMinor;
  const startingNetWorthMinor =
    exactPrevSnap?.netWorth ??
    earlierSnap?.netWorth ??
    firstInRangeSnap?.netWorth ??
    endingNetWorthMinor -
      currentStats.summary.incomeMinor +
      currentStats.summary.expensesMinor -
      currentStats.debtPaydownMinor;

  const marketAndFxDeltaMinor =
    endingNetWorthMinor -
    (startingNetWorthMinor +
      currentStats.summary.incomeMinor -
      currentStats.summary.expensesMinor +
      currentStats.debtPaydownMinor);

  return {
    startDate: input.startDate,
    endDate: input.endDate,
    compareStartDate: input.compareStartDate,
    compareEndDate: input.compareEndDate,
    current: currentStats.summary,
    previous: previousStats.summary,
    deltas: {
      incomeDeltaMinor: currentStats.summary.incomeMinor - previousStats.summary.incomeMinor,
      incomeDeltaPct: computePctDelta(
        currentStats.summary.incomeMinor,
        previousStats.summary.incomeMinor
      ),
      expensesDeltaMinor:
        currentStats.summary.expensesMinor - previousStats.summary.expensesMinor,
      expensesDeltaPct: computePctDelta(
        currentStats.summary.expensesMinor,
        previousStats.summary.expensesMinor
      ),
      netCashFlowDeltaMinor:
        currentStats.summary.netCashFlowMinor - previousStats.summary.netCashFlowMinor,
      savingsRateDeltaPts:
        Math.round(
          (currentStats.summary.savingsRatePct - previousStats.summary.savingsRatePct) * 10
        ) / 10,
    },
    netWorthWaterfall: {
      startingNetWorthMinor,
      incomeMinor: currentStats.summary.incomeMinor,
      expensesMinor: currentStats.summary.expensesMinor,
      debtPaydownMinor: currentStats.debtPaydownMinor,
      marketAndFxDeltaMinor,
      endingNetWorthMinor,
    },
    topMerchants,
    categoryGrowth,
    monthlyTrajectory,
    budgetVariance,
  };
}
