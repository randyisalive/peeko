import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, pool } from '@/db';
import { accounts, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const maintenanceSchema = z.object({
  action: z.enum(['integrity_check', 'vacuum', 'all']).optional().default('all'),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = maintenanceSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid maintenance request' }, { status: 400 });
    }

    await pool.query('SELECT 1;');

    const [userAccounts, userTransactions] = await Promise.all([
      db.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, user.id)),
      db
        .select({ id: transactions.id, accountId: transactions.accountId })
        .from(transactions)
        .where(eq(transactions.userId, user.id)),
    ]);

    const accountIdSet = new Set(userAccounts.map((a) => a.id));
    const orphanedAccountRefs = userTransactions.filter(
      (tx) => tx.accountId !== null && !accountIdSet.has(tx.accountId)
    ).length;

    const integrityResult =
      orphanedAccountRefs === 0
        ? 'PostgreSQL connection healthy & user ledger verified'
        : `PostgreSQL healthy (${orphanedAccountRefs} transaction(s) missing an account link)`;

    return NextResponse.json({
      ok: orphanedAccountRefs === 0,
      integrityResult,
      vacuumRan: false,
      ranAt: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err, 'POST /api/data-health/maintenance', 'Database maintenance failed');
  }
}
