import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import {
  accounts,
  aiReports,
  categories,
  categoryBudgetOverrides,
  fxRates,
  holdings,
  loans,
  netWorthSnapshots,
  recurringTransactions,
  savingsGoals,
  settings,
  transactions,
  transactionSplits,
} from '@/db/schema';
import { resolveEffectiveCategoryBudget } from './budget-overrides';
import {
  calculateBudgetSplit,
  calculateCreditUtilization,
  calculateDTI,
  calculateEmergencyFundRunway,
  calculateGoalProgress,
  calculateNetWorth,
  calculatePortfolioSummary,
  calculateSavingsRate,
} from './metrics';
import { calculateSafeToSpend } from './safe-to-spend';
import { processAutoPostRecurring } from './ledger';

export function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthDateRange(month: string): {
  start: string;
  end: string;
  daysInMonth: number;
  daysRemaining: number;
} {
  const [yStr, mStr] = month.split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const m1 = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const daysInMonth = new Date(year, m1, 0).getDate();
  const start = `${year}-${String(m1).padStart(2, '0')}-01`;
  const end = `${year}-${String(m1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const now = new Date();
  const currentYm = getCurrentYearMonth();
  let daysRemaining = daysInMonth;
  if (month === currentYm) {
    daysRemaining = Math.max(1, daysInMonth - now.getDate() + 1);
  } else if (month < currentYm) {
    daysRemaining = 1;
  }
  return { start, end, daysInMonth, daysRemaining };
}

function getPreviousMonths(month: string, count: number): string[] {
  const [yStr, mStr] = month.split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const m1 = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const total = year * 12 + (m1 - 1) - i;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    result.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return result;
}

export async function getMonthlyDashboardData(
  userId: string,
  requestedMonth?: string,
  requestedProfileId?: number | 'all'
) {
  await ensureDbReady();
  await processAutoPostRecurring(userId);

  const month =
    requestedMonth && /^\d{4}-\d{2}$/.test(requestedMonth)
      ? requestedMonth
      : getCurrentYearMonth();
  const { daysRemaining } = getMonthDateRange(month);

  const [
    [cfg],
    rawAccounts,
    allCategories,
    rawLoans,
    rawGoals,
    allRecurring,
    rawTransactions,
    allSplits,
    allFxRates,
    allHoldings,
    allSnapshots,
    latestReports,
    allMonthOverrides,
  ] = await Promise.all([
    db.select().from(settings).where(eq(settings.userId, userId)),
    db.select().from(accounts).where(eq(accounts.userId, userId)),
    db.select().from(categories).where(eq(categories.userId, userId)),
    db.select().from(loans).where(eq(loans.userId, userId)),
    db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)),
    db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, userId)),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt)))
      .orderBy(desc(transactions.date), desc(transactions.id)),
    db.select().from(transactionSplits).where(eq(transactionSplits.userId, userId)),
    db.select().from(fxRates).where(eq(fxRates.userId, userId)),
    db.select().from(holdings).where(eq(holdings.userId, userId)),
    db.select().from(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId)),
    db
      .select()
      .from(aiReports)
      .where(eq(aiReports.userId, userId))
      .orderBy(desc(aiReports.createdAt))
      .limit(3),
    db
      .select()
      .from(categoryBudgetOverrides)
      .where(
        and(
          eq(categoryBudgetOverrides.userId, userId),
          eq(categoryBudgetOverrides.month, month)
        )
      ),
  ]);

  const effectiveProfile =
    requestedProfileId === 'all'
      ? 0
      : typeof requestedProfileId === 'number'
        ? requestedProfileId
        : (cfg?.activeProfileId ?? 1);

  const overrideProfileId = effectiveProfile > 0 ? effectiveProfile : (cfg?.activeProfileId ?? 1);
  const monthOverrideMap = new Map<number, number>();
  for (const ov of allMonthOverrides) {
    if (ov.profileId === overrideProfileId) {
      monthOverrideMap.set(ov.categoryId, ov.amount);
    }
  }

  const matchProfile = <T extends { profileId: number }>(row: T) =>
    effectiveProfile <= 0 || row.profileId === effectiveProfile;

  const allAccounts = rawAccounts.filter(matchProfile);
  const allLoans = rawLoans.filter(matchProfile);
  const allGoals = rawGoals.filter(matchProfile);
  const allTransactions = rawTransactions.filter(matchProfile);

  const baseCurrency = cfg?.currency ?? 'USD';
  const fxMap = new Map(allFxRates.map((r) => [r.currency.toUpperCase(), r.rateToBase]));
  const catMap = new Map(allCategories.map((c) => [c.id, c]));
  const splitsByTx = new Map<number, typeof allSplits>();
  for (const sp of allSplits) {
    const list = splitsByTx.get(sp.transactionId) ?? [];
    list.push(sp);
    splitsByTx.set(sp.transactionId, list);
  }

  const monthTxs = allTransactions.filter((t) => t.date.startsWith(month));

  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  let monthlyLoanPaymentsActual = 0;
  let monthlySavingsTransfers = 0;
  let fixedBillsActual = 0;
  let discretionarySpentActual = 0;
  let needsTotal = 0;
  let wantsTotal = 0;

  const categorySpendMap = new Map<number, number>();

  for (const tx of monthTxs) {
    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
    if (tx.type === 'income') {
      monthlyIncome += tx.amount;
    } else if (tx.type === 'expense') {
      monthlyExpenses += tx.amount;
      const txSplits = splitsByTx.get(tx.id);

      if (txSplits && txSplits.length > 0 && !tx.loanId) {
        for (const sp of txSplits) {
          const spCat = sp.categoryId ? catMap.get(sp.categoryId) : undefined;
          if (sp.categoryId) {
            categorySpendMap.set(
              sp.categoryId,
              (categorySpendMap.get(sp.categoryId) ?? 0) + sp.amount
            );
          }
          if (spCat?.bucket === 'debt') {
            monthlyLoanPaymentsActual += sp.amount;
          } else if (spCat?.isFixed) {
            fixedBillsActual += sp.amount;
          } else {
            discretionarySpentActual += sp.amount;
          }
          if (spCat?.bucket === 'needs') needsTotal += sp.amount;
          else if (spCat?.bucket === 'wants') wantsTotal += sp.amount;
        }
      } else {
        if (tx.categoryId) {
          categorySpendMap.set(
            tx.categoryId,
            (categorySpendMap.get(tx.categoryId) ?? 0) + tx.amount
          );
        }

        const isLoanTx = Boolean(tx.loanId) || cat?.bucket === 'debt';
        if (isLoanTx) {
          monthlyLoanPaymentsActual += tx.amount;
        } else if (cat?.isFixed) {
          fixedBillsActual += tx.amount;
        } else {
          discretionarySpentActual += tx.amount;
        }

        if (cat?.bucket === 'needs') needsTotal += tx.amount;
        else if (cat?.bucket === 'wants') wantsTotal += tx.amount;
      }
    } else if (tx.type === 'transfer' && (tx.goalId || cat?.bucket === 'savings')) {
      monthlySavingsTransfers += tx.amount;
    }
  }

  const activeLoans = allLoans.filter((l) => l.isActive && l.currentBalance > 0);
  const minimumLoanPayments = activeLoans.reduce((s, l) => s + l.minimumPayment, 0);

  const activeFixedExpenseRecurring = allRecurring
    .filter((r) => r.isActive && r.type === 'expense')
    .reduce((sum, r) => {
      if (r.frequency === 'weekly') return sum + r.amount * 4;
      if (r.frequency === 'biweekly') return sum + r.amount * 2;
      if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
      return sum + r.amount;
    }, 0);

  const overriddenFixedCategoryTotal = allCategories
    .filter((c) => c.type === 'expense' && c.isFixed && monthOverrideMap.has(c.id))
    .reduce((sum, c) => sum + (monthOverrideMap.get(c.id) ?? 0), 0);

  const reservedFixedBills = Math.max(
    fixedBillsActual,
    activeFixedExpenseRecurring,
    overriddenFixedCategoryTotal
  );
  const reservedLoanPayments = Math.max(minimumLoanPayments, monthlyLoanPaymentsActual);
  const plannedGoalSavings = allGoals.reduce((s, g) => s + g.monthlyContribution, 0);
  const reservedSavingsTargets = Math.max(plannedGoalSavings, monthlySavingsTransfers);

  const recurringMonthlyIncome = allRecurring
    .filter((r) => r.isActive && r.type === 'income')
    .reduce((sum, r) => {
      if (r.frequency === 'weekly') return sum + r.amount * 4;
      if (r.frequency === 'biweekly') return sum + r.amount * 2;
      if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
      return sum + r.amount;
    }, 0);
  const effectiveMonthlyIncome = monthlyIncome > 0 ? monthlyIncome : recurringMonthlyIncome;

  const safeToSpend = calculateSafeToSpend({
    monthlyIncome: effectiveMonthlyIncome,
    fixedBills: reservedFixedBills,
    minimumLoanPayments: reservedLoanPayments,
    savingsTargets: reservedSavingsTargets,
    spentSoFar: discretionarySpentActual,
    daysRemainingInMonth: daysRemaining,
  });

  const netSavings = monthlyIncome - monthlyExpenses;
  const savingsRate = calculateSavingsRate(monthlyIncome, monthlyExpenses);

  const netWorthSummary = calculateNetWorth(allAccounts, activeLoans, baseCurrency, fxMap);
  const creditUtilization = calculateCreditUtilization(allAccounts, baseCurrency, fxMap);
  const portfolioSummary = calculatePortfolioSummary(allHoldings, baseCurrency, fxMap);
  const dti = calculateDTI(minimumLoanPayments, effectiveMonthlyIncome);

  const essentialMonthlyExpenses = Math.max(
    needsTotal + minimumLoanPayments,
    reservedFixedBills + minimumLoanPayments
  );

  const emergencyFund = calculateEmergencyFundRunway(
    netWorthSummary.liquidSavings,
    essentialMonthlyExpenses,
    cfg?.emergencyFundTargetMonths ?? 6
  );

  const categoryBreakdown = allCategories
    .filter((c) => c.type === 'expense')
    .map((c) => {
      const spent = categorySpendMap.get(c.id) ?? 0;
      const overrideBudget = monthOverrideMap.get(c.id);
      const effectiveBudget = resolveEffectiveCategoryBudget(c.monthlyBudget, overrideBudget);
      const pctUsed =
        effectiveBudget > 0 ? Math.round((spent / effectiveBudget) * 1000) / 10 : 0;
      return {
        categoryId: c.id,
        name: c.name,
        bucket: c.bucket,
        isFixed: c.isFixed,
        color: c.color,
        spent,
        budget: effectiveBudget,
        baseBudget: c.monthlyBudget,
        isOverridden: overrideBudget !== undefined,
        pctUsed,
      };
    })
    .filter((c) => c.spent > 0 || c.budget > 0)
    .sort((a, b) => b.spent - a.spent);

  const months6 = getPreviousMonths(month, 6);
  const monthlyTrend = months6.map((m) => {
    let income = 0;
    let expenses = 0;
    for (const tx of allTransactions) {
      if (!tx.date.startsWith(m)) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expenses += tx.amount;
    }
    return {
      month: m,
      income,
      expenses,
      netSavings: income - expenses,
    };
  });

  const snapshotMap = new Map(allSnapshots.map((s) => [s.month, s]));
  const netWorthHistory = months6.map((m) => {
    const snap = snapshotMap.get(m);
    if (snap) {
      return {
        month: m,
        totalAssets: snap.totalAssets,
        totalLiabilities: snap.totalLiabilities,
        netWorth: snap.netWorth,
      };
    }
    return {
      month: m,
      totalAssets: netWorthSummary.totalAssets,
      totalLiabilities: netWorthSummary.totalLiabilities,
      netWorth: netWorthSummary.netWorth,
    };
  });

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const in30Days = new Date(today.getTime() + 30 * 86400000).toISOString().slice(0, 10);

  const overdueRecurring = allRecurring
    .filter((r) => r.isActive && !r.autoPost && r.nextDueDate < todayStr)
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      amount: r.amount,
      nextDueDate: r.nextDueDate,
    }))
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

  const upcomingItems: Array<{
    id: string;
    kind: 'bill' | 'loan';
    name: string;
    dueDate: string;
    amount: number;
  }> = [];

  for (const r of allRecurring) {
    if (!r.isActive || r.type !== 'expense') continue;
    if (r.nextDueDate >= todayStr && r.nextDueDate <= in30Days) {
      upcomingItems.push({
        id: `rec-${r.id}`,
        kind: 'bill',
        name: r.name,
        dueDate: r.nextDueDate,
        amount: r.amount,
      });
    }
  }

  for (const loan of activeLoans) {
    const dueThisMonth = new Date(today.getFullYear(), today.getMonth(), loan.dueDay);
    const nextDue =
      dueThisMonth.toISOString().slice(0, 10) >= todayStr
        ? dueThisMonth
        : new Date(today.getFullYear(), today.getMonth() + 1, loan.dueDay);
    const dueStr = nextDue.toISOString().slice(0, 10);
    if (dueStr <= in30Days) {
      upcomingItems.push({
        id: `loan-${loan.id}`,
        kind: 'loan',
        name: loan.name,
        dueDate: dueStr,
        amount: loan.minimumPayment,
      });
    }
  }
  upcomingItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const budgetSplit = calculateBudgetSplit(
    effectiveMonthlyIncome,
    needsTotal,
    wantsTotal,
    monthlySavingsTransfers + monthlyLoanPaymentsActual,
    {
      needs: cfg?.needsTargetPct ?? 50,
      wants: cfg?.wantsTargetPct ?? 30,
      savings: cfg?.savingsTargetPct ?? 20,
    }
  );

  const goalsWithProgress = allGoals.map((g) => ({
    ...g,
    ...calculateGoalProgress(g),
  }));

  return {
    month,
    currency: baseCurrency,
    hasData: allTransactions.length > 0 || allAccounts.length > 0 || activeLoans.length > 0,
    cashFlow: {
      monthlyIncome,
      effectiveMonthlyIncome,
      monthlyExpenses,
      monthlyLoanPaymentsActual,
      monthlySavingsTransfers,
      netSavings,
      savingsRate,
    },
    safeToSpend,
    netWorth: netWorthSummary,
    creditUtilization,
    portfolioSummary,
    dti,
    emergencyFund,
    budgetSplit,
    categoryBreakdown,
    monthlyTrend,
    netWorthHistory,
    overdueRecurring,
    upcomingItems: upcomingItems.slice(0, 8),
    loans: activeLoans,
    goals: goalsWithProgress,
    recentTransactions: monthTxs.slice(0, 6).map((t) => ({
      ...t,
      categoryName: t.categoryId
        ? catMap.get(t.categoryId)?.name ?? 'Uncategorized'
        : 'Uncategorized',
      categoryColor: t.categoryId ? catMap.get(t.categoryId)?.color ?? '#64748b' : '#64748b',
    })),
    latestReport: latestReports[0] ?? null,
    essentialMonthlyExpenses,
    reservedFixedBills,
    minimumLoanPayments,
    reservedSavingsTargets,
    discretionarySpentActual,
    daysRemainingInMonth: daysRemaining,
  };
}
