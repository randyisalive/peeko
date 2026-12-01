import { and, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import {
  accounts,
  categories,
  categoryBudgetOverrides,
  fxRates,
  loans,
  netWorthSnapshots,
  settings,
  transactions,
  transactionSplits,
} from '@/db/schema';
import { calculateAnnualReview, type AnnualReviewResult } from './annual-review';
import { calculateNetWorth } from './metrics';

function shiftIsoDateYears(isoDate: string, deltaYears: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${y + deltaYears}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export async function loadAnnualReviewForWorkspace(params: {
  userId: string;
  startDate?: string | null;
  endDate?: string | null;
  compareStartDate?: string | null;
  compareEndDate?: string | null;
  profileId?: number | null;
}): Promise<{
  review: AnnualReviewResult;
  currency: string;
  profileId: number;
}> {
  await ensureDbReady();
  const { userId } = params;
  const currentYear = new Date().getFullYear();
  const startDate =
    params.startDate && /^\d{4}-\d{2}-\d{2}$/.test(params.startDate)
      ? params.startDate
      : `${currentYear}-01-01`;
  const endDate =
    params.endDate && /^\d{4}-\d{2}-\d{2}$/.test(params.endDate)
      ? params.endDate
      : `${currentYear}-12-31`;
  const compareStartDate =
    params.compareStartDate && /^\d{4}-\d{2}-\d{2}$/.test(params.compareStartDate)
      ? params.compareStartDate
      : shiftIsoDateYears(startDate, -1);
  const compareEndDate =
    params.compareEndDate && /^\d{4}-\d{2}-\d{2}$/.test(params.compareEndDate)
      ? params.compareEndDate
      : shiftIsoDateYears(endDate, -1);

  const [
    [cfg],
    rawAccounts,
    rawLoans,
    rawTxs,
    allSplits,
    allCats,
    allOverrides,
    allSnapshots,
    allFxRates,
  ] = await Promise.all([
    db.select().from(settings).where(eq(settings.userId, userId)),
    db.select().from(accounts).where(eq(accounts.userId, userId)),
    db.select().from(loans).where(eq(loans.userId, userId)),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt))),
    db.select().from(transactionSplits).where(eq(transactionSplits.userId, userId)),
    db.select().from(categories).where(eq(categories.userId, userId)),
    db.select().from(categoryBudgetOverrides).where(eq(categoryBudgetOverrides.userId, userId)),
    db.select().from(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId)),
    db.select().from(fxRates).where(eq(fxRates.userId, userId)),
  ]);

  const effectiveProfile =
    params.profileId === 0
      ? 0
      : typeof params.profileId === 'number' && params.profileId > 0
        ? params.profileId
        : (cfg?.activeProfileId ?? 1);

  const matchProfile = <T extends { profileId: number }>(r: T) =>
    effectiveProfile <= 0 || r.profileId === effectiveProfile;

  const profileAccounts = rawAccounts.filter(matchProfile);
  const profileLoans = rawLoans.filter(matchProfile).filter((l) => l.isActive && l.currentBalance > 0);
  const profileTxs = rawTxs.filter(matchProfile);
  const overrideProfileId = effectiveProfile > 0 ? effectiveProfile : (cfg?.activeProfileId ?? 1);
  const profileOverrides = allOverrides.filter((o) => o.profileId === overrideProfileId);

  const currency = cfg?.currency ?? 'USD';
  const fxMap = new Map(allFxRates.map((r) => [r.currency.toUpperCase(), r.rateToBase]));
  const nw = calculateNetWorth(profileAccounts, profileLoans, currency, fxMap);

  const review = calculateAnnualReview({
    startDate,
    endDate,
    compareStartDate,
    compareEndDate,
    transactions: profileTxs,
    splits: allSplits,
    categories: allCats,
    budgetOverrides: profileOverrides,
    snapshots: allSnapshots,
    currentNetWorthMinor: nw.netWorth,
  });

  return { review, currency, profileId: effectiveProfile };
}
