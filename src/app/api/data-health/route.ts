import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, fxRates, settings, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { analyzeDataHealth } from '@/lib/finance/data-health';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const profileParam = req.nextUrl.searchParams.get('profileId');
    const parsedProfile = profileParam !== null ? parseInt(profileParam, 10) : NaN;

    const [[cfg], rawAccounts, rawTxs, allFxRates] = await Promise.all([
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, user.id), isNull(transactions.deletedAt))),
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
    const accountIds = new Set(profileAccounts.map((a) => a.id));

    const report = analyzeDataHealth({
      transactions: profileTxs,
      fxRates: allFxRates,
      baseCurrency: cfg?.currency ?? 'USD',
      accountIds,
    });

    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err, 'GET /api/data-health', 'Failed to run data health check');
  }
}
