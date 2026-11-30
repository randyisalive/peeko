import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, loans } from '@/db/schema';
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
    await ensureDbReady();
    const { id } = await context.params;
    const loanId = parseInt(id, 10);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid loan ID' }, { status: 400 });
    }

    const [loan] = await db.select().from(loans).where(eq(loans.id, loanId));
    if (!loan) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }

    const json = await req.json();
    const parsed = paymentSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payment payload' }, { status: 400 });
    }

    const [loanCat] = await db
      .select()
      .from(categories)
      .where(eq(categories.bucket, 'debt'));

    const tx = await insertTransactionWithEffects({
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

    const [updatedLoan] = await db.select().from(loans).where(eq(loans.id, loan.id));
    return NextResponse.json({ transaction: tx, loan: updatedLoan }, { status: 201 });
  } catch (err) {
    console.error('POST /api/loans/[id]/payment error:', err);
    return NextResponse.json({ error: 'Failed to record loan payment' }, { status: 500 });
  }
}
