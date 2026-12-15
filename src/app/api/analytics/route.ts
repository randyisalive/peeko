import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { recurringTransactions, settings, transactions } from '@/db/schema';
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
    const monthParam = sp.get('month') ?? undefined;

    const [dash, [cfg], allRecurring, allTx] = await Promise.all([
      getMonthlyDashboardData(user.id, monthParam),
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, user.id)),
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, user.id), isNull(transactions.deletedAt)))
        .orderBy(desc(transactions.date)),
    ]);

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
      forecast,
      anomalies,
      creditUtilization: dash.creditUtilization,
      portfolioSummary: dash.portfolioSummary,
      scenarioBaseline,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/analytics', 'Failed to compute analytics');
  }
}
