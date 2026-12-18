import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import {
  accounts,
  alertDismissals,
  alertRules,
  categories,
  categoryBudgetOverrides,
  fxRates,
  recurringTransactions,
  settings,
  statementReviews,
  syncTargets,
  transactions,
  transactionSplits,
} from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { evaluateAlerts } from '@/lib/finance/alerts';
import { resolveEffectiveCategoryBudget } from '@/lib/finance/budget-overrides';
import {
  getCurrentYearMonth,
  getMonthlyDashboardData,
} from '@/lib/finance/dashboard-service';
import { calculateCreditUtilization } from '@/lib/finance/metrics';
import { accountPosting, summarizeStatement, type Posting } from '@/lib/finance/statement-review';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const monthParam = sp.get('month');
    const month =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : getCurrentYearMonth();
    const profileParam = sp.get('profileId');
    const parsedProfile = profileParam !== null ? parseInt(profileParam, 10) : NaN;

    const [
      [cfg],
      rawAccounts,
      allRecurring,
      rawTxs,
      allSplits,
      allCategories,
      monthOverrides,
      allReviews,
      allSyncTargets,
      allRules,
      allDismissals,
      allFxRates,
    ] = await Promise.all([
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, user.id)),
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, user.id), isNull(transactions.deletedAt))),
      db.select().from(transactionSplits).where(eq(transactionSplits.userId, user.id)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db
        .select()
        .from(categoryBudgetOverrides)
        .where(
          and(
            eq(categoryBudgetOverrides.userId, user.id),
            eq(categoryBudgetOverrides.month, month)
          )
        ),
      db.select().from(statementReviews).where(eq(statementReviews.userId, user.id)),
      db.select().from(syncTargets).where(eq(syncTargets.userId, user.id)),
      db.select().from(alertRules).where(eq(alertRules.userId, user.id)),
      db.select().from(alertDismissals).where(eq(alertDismissals.userId, user.id)),
      db.select().from(fxRates).where(eq(fxRates.userId, user.id)),
    ]);

    const effectiveProfile =
      Number.isFinite(parsedProfile) && parsedProfile >= 0
        ? parsedProfile
        : (cfg?.activeProfileId ?? 1);
    const matchProfile = <T extends { profileId: number }>(r: T) =>
      effectiveProfile <= 0 || r.profileId === effectiveProfile;

    const profileAccounts = rawAccounts.filter(matchProfile);
    const profileTxs = rawTxs.filter(matchProfile);
    const overrideProfileId = effectiveProfile > 0 ? effectiveProfile : (cfg?.activeProfileId ?? 1);
    const profileRules = allRules.filter(
      (r) => effectiveProfile <= 0 || r.profileId === effectiveProfile
    );

    const baseCurrency = cfg?.currency ?? 'USD';
    const fxMap = new Map(allFxRates.map((r) => [r.currency.toUpperCase(), r.rateToBase]));
    const creditUtilization = calculateCreditUtilization(profileAccounts, baseCurrency, fxMap);

    const splitsByTx = new Map<number, typeof allSplits>();
    for (const spRow of allSplits) {
      const list = splitsByTx.get(spRow.transactionId) ?? [];
      list.push(spRow);
      splitsByTx.set(spRow.transactionId, list);
    }

    const catSpend = new Map<number, number>();
    for (const tx of profileTxs) {
      if (tx.type !== 'expense' || !tx.date.startsWith(month)) continue;
      const splits = splitsByTx.get(tx.id);
      if (splits && splits.length > 0 && !tx.loanId) {
        for (const s of splits) {
          if (s.categoryId) {
            catSpend.set(s.categoryId, (catSpend.get(s.categoryId) ?? 0) + s.amount);
          }
        }
      } else if (tx.categoryId) {
        catSpend.set(tx.categoryId, (catSpend.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    const overrideMap = new Map<number, number>();
    for (const ov of monthOverrides) {
      if (ov.profileId === overrideProfileId) overrideMap.set(ov.categoryId, ov.amount);
    }

    const categoryProgress = allCategories.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      effectiveBudgetMinor: resolveEffectiveCategoryBudget(c.monthlyBudget, overrideMap.get(c.id)),
      spentMinor: catSpend.get(c.id) ?? 0,
    }));

    const accountMap = new Map(profileAccounts.map((a) => [a.id, a]));
    const postingsByAccount = new Map<number, Map<number, Posting>>();
    for (const acc of profileAccounts) {
      postingsByAccount.set(acc.id, new Map());
    }
    for (const tx of profileTxs) {
      for (const accId of new Set([tx.accountId, tx.toAccountId])) {
        if (!accId || !accountMap.has(accId)) continue;
        const p = accountPosting(tx, accId);
        if (p) postingsByAccount.get(accId)?.set(p.id, p);
      }
    }

    const reviewSummaries = allReviews
      .filter((rev) => accountMap.has(rev.accountId))
      .map((rev) => {
        const acc = accountMap.get(rev.accountId)!;
        const postings = postingsByAccount.get(acc.id) ?? new Map<number, Posting>();
        const sum = summarizeStatement(
          rev,
          rev.statementRows,
          postings,
          acc.type === 'credit_card'
        );
        return {
          accountId: rev.accountId,
          accountName: acc.name,
          month: rev.month,
          unmatchedCount: sum.unmatched + sum.changed,
          differenceMinor: sum.difference,
          completedAt: rev.completedAt,
        };
      });

    const todayIso = new Date().toISOString().slice(0, 10);
    const dashData = await getMonthlyDashboardData(
      user.id,
      month,
      effectiveProfile <= 0 ? 'all' : effectiveProfile
    );
    const alerts = evaluateAlerts({
      month,
      todayIso,
      recurringItems: allRecurring,
      creditUtilization: creditUtilization.cards.map((c) => ({
        accountId: c.accountId,
        accountName: c.name,
        utilizationPct: c.utilizationPct,
        balance: c.balance,
        creditLimit: c.creditLimit,
      })),
      transactions: profileTxs,
      categoryProgress,
      statementReviews: reviewSummaries,
      syncTargets: allSyncTargets,
      rules: profileRules,
      dismissedKeys: allDismissals.map((d) => d.alertKey),
      overdueIncomeSources: dashData.incomePlan.overdueSources,
      cashGap: dashData.monthlyPlan.cashGap,
    });

    return NextResponse.json({
      alerts,
      currency: baseCurrency,
      dismissedCount: allDismissals.length,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/alerts', 'Failed to evaluate alerts');
  }
}
