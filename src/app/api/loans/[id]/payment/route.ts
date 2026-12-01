import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, loans } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { insertTransactionWithEffects } from '@/lib/finance/ledger';

const paymentSchema = z.object({
  amount: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  accountId: z.number().int().positive().nullable().optional(),
  notes: z.string().max(500).optional().default(''),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const loanId = parseInt(id, 10);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid loan ID' }, { status: 400 });
    }

    const [loan] = await db
      .select()
      .from(loans)
      .where(and(eq(loans.id, loanId), eq(loans.userId, user.id)));
    if (!loan) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }

    const json = await req.json();
    const parsed = paymentSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payment payload' }, { status: 400 });
    }

    const refErr = await validateOwnedReferences(user.id, {
      accountId: parsed.data.accountId ?? null,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const [loanCat] = await db
      .select()
      .from(categories)
      .where(and(eq(categories.userId, user.id), eq(categories.bucket, 'debt')));

    const tx = await insertTransactionWithEffects({
      userId: user.id,
      profileId: loan.profileId,
      date: parsed.data.date,
      amount: parsed.data.amount,
      type: 'expense',
      description: `${loan.name} Payment`,
      notes: parsed.data.notes,
      tags: JSON.stringify(['loan-payment']),
      categoryId: loanCat?.id ?? null,
      accountId: parsed.data.accountId ?? null,
      toAccountId: null,
      loanId: loan.id,
      goalId: null,
      recurringId: null,
      createdAt: new Date().toISOString(),
    });

    const [updatedLoan] = await db
      .select()
      .from(loans)
      .where(and(eq(loans.id, loan.id), eq(loans.userId, user.id)));
    return NextResponse.json({ transaction: tx, loan: updatedLoan }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/loans/[id]/payment', 'Failed to record loan payment');
  }
}
