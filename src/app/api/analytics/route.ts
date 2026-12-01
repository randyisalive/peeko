import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { categories, recurringTransactions, settings, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { getMonthlyDashboardData } from '@/lib/finance/dashboard-service';
import { forecastCashFlow } from '@/lib/finance/forecast';
import { detectSubscriptionAnomalies } from '@/lib/finance/subscriptions';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const months = Math.min(24, Math.max(1, parseInt(sp.get('months') || '6', 10) || 6));
    const year = sp.get('year') || String(new Date().getFullYear());
    const monthParam = sp.get('month') ?? undefined;

    const [dash, [cfg], allRecurring, allTx, allCats] = await Promise.all([
      getMonthlyDashboardData(user.id, monthParam),
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, user.id)),
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, user.id), isNull(transactions.deletedAt)))
        .orderBy(desc(transactions.date)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
    ]);

    const catMap = new Map(allCats.map((c) => [c.id, c.name]));

    const recentDiscretionary = dash.discretionarySpentActual;
    const plannedGoalContributions = dash.goals.reduce((s, g) => s + g.monthlyContribution, 0);

    const forecast = forecastCashFlow({
      startingLiquidBalance: dash.netWorth.liquidSavings,
      recurringItems: allRecurring,
      activeLoans: dash.loans,
      monthlyGoalContributions: plannedGoalContributions,
      averageDiscretionaryExpenses: recentDiscretionary,
      months,
      startMonth: dash.month,
    });

    const anomalies = detectSubscriptionAnomalies(allTx, allRecurring);

    const taxTxs = allTx.filter((t) => t.isTaxDeductible && t.date.startsWith(year));
    const taxByCategoryMap = new Map<string, { category: string; total: number; count: number }>();
    let totalTaxDeductible = 0;

    for (const tx of taxTxs) {
      totalTaxDeductible += tx.amount;
      const catName = tx.categoryId ? catMap.get(tx.categoryId) ?? 'Uncategorized' : 'Uncategorized';
      const entry = taxByCategoryMap.get(catName) ?? { category: catName, total: 0, count: 0 };
      entry.total += tx.amount;
      entry.count++;
      taxByCategoryMap.set(catName, entry);
    }

    const scenarioBaseline = {
      monthlyIncome: dash.cashFlow.effectiveMonthlyIncome,
      fixedBills: dash.reservedFixedBills,
      minimumLoanPayments: dash.minimumLoanPayments,
      savingsTargets: dash.reservedSavingsTargets,
      discretionarySpent: dash.discretionarySpentActual,
      liquidSavings: dash.netWorth.liquidSavings,
      essentialMonthlyExpenses: dash.essentialMonthlyExpenses,
      emergencyTargetMonths: cfg?.emergencyFundTargetMonths ?? 6,
      daysRemainingInMonth: dash.daysRemainingInMonth,
      loans: dash.loans.map((l) => ({
        id: l.id,
        name: l.name,
        currentBalance: l.currentBalance,
        apr: l.apr,
        minimumPayment: l.minimumPayment,
      })),
    };

    return NextResponse.json({
      currency: dash.currency,
      month: dash.month,
      year,
      forecast,
      anomalies,
      creditUtilization: dash.creditUtilization,
      portfolioSummary: dash.portfolioSummary,
      taxSummary: {
        year,
        totalDeductible: totalTaxDeductible,
        count: taxTxs.length,
        byCategory: Array.from(taxByCategoryMap.values()).sort((a, b) => b.total - a.total),
        transactions: taxTxs.map((t) => ({
          id: t.id,
          date: t.date,
          description: t.description,
          amount: t.amount,
          type: t.type,
          categoryName: t.categoryId ? catMap.get(t.categoryId) ?? 'Uncategorized' : 'Uncategorized',
          notes: t.notes,
        })),
      },
      scenarioBaseline,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/analytics', 'Failed to compute analytics');
  }
}
