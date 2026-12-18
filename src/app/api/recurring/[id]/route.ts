import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { recurringTransactions } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  amount: z.number().int().positive().optional(),
  type: z.enum(['income', 'expense']).optional(),
  frequency: z.enum(['weekly', 'biweekly', 'monthly', 'yearly']).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  dateRule: z
    .enum(['fixed_day', 'working_days_before_month_end', 'last_day_of_month'])
    .optional(),
  businessDayOffset: z.number().int().min(1).max(10).optional(),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  autoPost: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isPrimaryIncome: z.boolean().optional(),
});

export async function PATCH(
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
    const json = await req.json();
    const parsed = patchSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const refErr = await validateOwnedReferences(user.id, {
      categoryId: parsed.data.categoryId,
      accountId: parsed.data.accountId,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const [updated] = await db
      .update(recurringTransactions)
      .set(parsed.data)
      .where(and(eq(recurringTransactions.id, recId), eq(recurringTransactions.userId, user.id)))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: 'Recurring item not found' }, { status: 404 });
    }
    return NextResponse.json({ recurring: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/recurring/[id]', 'Failed to update recurring item');
  }
}

export async function DELETE(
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
    const deleted = await db
      .delete(recurringTransactions)
      .where(and(eq(recurringTransactions.id, recId), eq(recurringTransactions.userId, user.id)))
      .returning({ id: recurringTransactions.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Recurring item not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/recurring/[id]', 'Failed to delete recurring item');
  }
}
