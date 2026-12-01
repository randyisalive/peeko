import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { savingsGoals } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const patchGoalSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  targetAmount: z.number().int().positive().optional(),
  currentAmount: z.number().int().min(0).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  monthlyContribution: z.number().int().min(0).optional(),
  category: z.enum(['emergency', 'sinking_fund', 'investment', 'purchase', 'other']).optional(),
  priority: z.number().int().min(1).max(10).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const goalId = parseInt(id, 10);
    if (!Number.isFinite(goalId)) {
      return NextResponse.json({ error: 'Invalid goal ID' }, { status: 400 });
    }
    const json = await req.json();
    const parsed = patchGoalSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid goal update' }, { status: 400 });
    }

    const [updated] = await db
      .update(savingsGoals)
      .set({ ...parsed.data, updatedAt: new Date().toISOString() })
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
    }
    return NextResponse.json({ goal: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/goals/[id]', 'Failed to update goal');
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
    const goalId = parseInt(id, 10);
    if (!Number.isFinite(goalId)) {
      return NextResponse.json({ error: 'Invalid goal ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, user.id)))
      .returning({ id: savingsGoals.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/goals/[id]', 'Failed to delete goal');
  }
}
