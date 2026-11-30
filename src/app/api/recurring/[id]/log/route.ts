import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { recurringTransactions } from '@/db/schema';
import { advanceDueDate, insertTransactionWithEffects } from '@/lib/finance/ledger';
import type { RecurringDateRule } from '@/lib/finance/recurring-dates';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const recId = parseInt(id, 10);
    if (!Number.isFinite(recId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const [rec] = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.id, recId));

    if (!rec) {
      return NextResponse.json({ error: 'Recurring item not found' }, { status: 404 });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const tx = await insertTransactionWithEffects({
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
      .where(eq(recurringTransactions.id, rec.id))
      .returning();

    return NextResponse.json({ transaction: tx, recurring: updatedRec }, { status: 201 });
  } catch (err) {
    console.error('POST /api/recurring/[id]/log error:', err);
    return NextResponse.json({ error: 'Failed to log recurring transaction' }, { status: 500 });
  }
}
