import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { savingsGoals } from '@/db/schema';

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
      .where(eq(savingsGoals.id, goalId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
    }
    return NextResponse.json({ goal: updated });
  } catch (err) {
    console.error('PATCH /api/goals/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update goal' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const goalId = parseInt(id, 10);
    if (!Number.isFinite(goalId)) {
      return NextResponse.json({ error: 'Invalid goal ID' }, { status: 400 });
    }
    await db.delete(savingsGoals).where(eq(savingsGoals.id, goalId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/goals/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete goal' }, { status: 500 });
  }
}
