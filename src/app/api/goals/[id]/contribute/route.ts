import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, savingsGoals } from '@/db/schema';
import { insertTransactionWithEffects } from '@/lib/finance/ledger';

const contributeSchema = z.object({
  amount: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  accountId: z.number().int().positive().nullable().optional(),
  toAccountId: z.number().int().positive().nullable().optional(),
  notes: z.string().max(500).optional().default(''),
});

export async function POST(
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

    const [goal] = await db.select().from(savingsGoals).where(eq(savingsGoals.id, goalId));
    if (!goal) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
    }

    const json = await req.json();
    const parsed = contributeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid contribution payload' }, { status: 400 });
    }

    const [savingsCat] = await db
      .select()
      .from(categories)
      .where(eq(categories.bucket, 'savings'));

    const d = parsed.data;
    const tx = await insertTransactionWithEffects({
      date: d.date,
      amount: d.amount,
      type: d.toAccountId ? 'transfer' : 'expense',
      description: `Contribution: ${goal.name}`,
      notes: d.notes,
      tags: JSON.stringify(['savings-goal']),
      categoryId: savingsCat?.id ?? null,
      accountId: d.accountId ?? null,
      toAccountId: d.toAccountId ?? null,
      loanId: null,
      goalId: goal.id,
      recurringId: null,
      createdAt: new Date().toISOString(),
    });

    const [updatedGoal] = await db.select().from(savingsGoals).where(eq(savingsGoals.id, goal.id));
    return NextResponse.json({ transaction: tx, goal: updatedGoal }, { status: 201 });
  } catch (err) {
    console.error('POST /api/goals/[id]/contribute error:', err);
    return NextResponse.json({ error: 'Failed to contribute to goal' }, { status: 500 });
  }
}
