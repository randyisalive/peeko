import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { recurringTransactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { advanceDueDate, insertTransactionWithEffects } from '@/lib/finance/ledger';
import type { RecurringDateRule } from '@/lib/finance/recurring-dates';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const recId = parseInt(id, 10);
    if (!Number.isFinite(recId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const [rec] = await db
      .select()
      .from(recurringTransactions)
      .where(and(eq(recurringTransactions.id, recId), eq(recurringTransactions.userId, user.id)));

    if (!rec) {
      return NextResponse.json({ error: 'Recurring item not found' }, { status: 404 });
    }

    const activeProfileId = await getUserActiveProfileId(user.id);
    const todayStr = new Date().toISOString().slice(0, 10);
    const tx = await insertTransactionWithEffects({
      userId: user.id,
      profileId: activeProfileId,
      date: todayStr,
      amount: rec.amount,
      type: rec.type,
      description: rec.name,
      notes: 'Logged from recurring schedule',
      tags: JSON.stringify(['recurring']),
      categoryId: rec.categoryId,
      accountId: rec.accountId,
      toAccountId: null,
      loanId: null,
      goalId: null,
      recurringId: rec.id,
      createdAt: new Date().toISOString(),
    });

    const nextDue = advanceDueDate(
      rec.nextDueDate,
      rec.frequency,
      (rec.dateRule as RecurringDateRule) || 'fixed_day',
      rec.businessDayOffset ?? 2
    );
    const [updatedRec] = await db
      .update(recurringTransactions)
      .set({ nextDueDate: nextDue })
      .where(and(eq(recurringTransactions.id, rec.id), eq(recurringTransactions.userId, user.id)))
      .returning();

    return NextResponse.json({ transaction: tx, recurring: updatedRec }, { status: 201 });
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/recurring/[id]/log',
      'Failed to log recurring transaction'
    );
  }
}
