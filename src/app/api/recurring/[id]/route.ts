import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { recurringTransactions } from '@/db/schema';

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
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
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
    const [updated] = await db
      .update(recurringTransactions)
      .set(parsed.data)
      .where(eq(recurringTransactions.id, recId))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: 'Recurring item not found' }, { status: 404 });
    }
    return NextResponse.json({ recurring: updated });
  } catch (err) {
    console.error('PATCH /api/recurring/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update recurring item' }, { status: 500 });
  }
}

export async function DELETE(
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
    await db.delete(recurringTransactions).where(eq(recurringTransactions.id, recId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/recurring/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete recurring item' }, { status: 500 });
  }
}
