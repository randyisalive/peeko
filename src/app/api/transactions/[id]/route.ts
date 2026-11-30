import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { transactions, transactionSplits } from '@/db/schema';
import {
  applyTransactionEffects,
  syncCurrentNetWorthSnapshot,
} from '@/lib/finance/ledger';

const splitItemSchema = z.object({
  categoryId: z.number().int().positive().nullable(),
  amount: z.number().int().positive(),
  note: z.string().max(200).optional().default(''),
});

const updateTxSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  amount: z.number().int().positive().optional(),
  type: z.enum(['income', 'expense', 'transfer']).optional(),
  description: z.string().min(1).max(200).optional(),
  notes: z.string().max(1000).optional(),
  tags: z.array(z.string()).optional(),
  isTaxDeductible: z.boolean().optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  toAccountId: z.number().int().positive().nullable().optional(),
  loanId: z.number().int().positive().nullable().optional(),
  goalId: z.number().int().positive().nullable().optional(),
  splits: z.array(splitItemSchema).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const txId = parseInt(id, 10);
    if (!Number.isFinite(txId)) {
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const [existing] = await db.select().from(transactions).where(eq(transactions.id, txId));
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const d = parsed.data;
    const nextAmount = d.amount ?? existing.amount;
    if (d.splits && d.splits.length > 0) {
      const splitSum = d.splits.reduce((s, sp) => s + sp.amount, 0);
      if (splitSum !== nextAmount) {
        return NextResponse.json(
          { error: 'Split amounts must sum exactly to the transaction total.' },
          { status: 400 }
        );
      }
    }

    await applyTransactionEffects(existing, -1);

    const nextType = d.type ?? existing.type;
    const [updated] = await db
      .update(transactions)
      .set({
        date: d.date ?? existing.date,
        amount: nextAmount,
        type: nextType,
        description: d.description !== undefined ? d.description.trim() : existing.description,
        notes: d.notes !== undefined ? d.notes : existing.notes,
        tags: d.tags !== undefined ? JSON.stringify(d.tags) : existing.tags,
        isTaxDeductible:
          d.isTaxDeductible !== undefined ? d.isTaxDeductible : existing.isTaxDeductible,
        categoryId:
          d.splits && d.splits.length > 0
            ? d.splits[0].categoryId
            : d.categoryId !== undefined
              ? d.categoryId
              : existing.categoryId,
        accountId: d.accountId !== undefined ? d.accountId : existing.accountId,
        toAccountId:
          nextType === 'transfer'
            ? d.toAccountId !== undefined
              ? d.toAccountId
              : existing.toAccountId
            : null,
        loanId: d.loanId !== undefined ? d.loanId : existing.loanId,
        goalId: d.goalId !== undefined ? d.goalId : existing.goalId,
      })
      .where(eq(transactions.id, txId))
      .returning();

    if (d.splits !== undefined) {
      await db.delete(transactionSplits).where(eq(transactionSplits.transactionId, txId));
      if (d.splits.length > 0) {
        await db.insert(transactionSplits).values(
          d.splits.map((sp) => ({
            transactionId: txId,
            categoryId: sp.categoryId,
            amount: sp.amount,
            note: sp.note,
          }))
        );
      }
    }

    await applyTransactionEffects(updated, 1);
    await syncCurrentNetWorthSnapshot();

    return NextResponse.json({ transaction: updated });
  } catch (err) {
    console.error('PATCH /api/transactions/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const txId = parseInt(id, 10);
    if (!Number.isFinite(txId)) {
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const [existing] = await db.select().from(transactions).where(eq(transactions.id, txId));
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    await applyTransactionEffects(existing, -1);
    await db.delete(transactions).where(eq(transactions.id, txId));
    await syncCurrentNetWorthSnapshot();

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/transactions/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete transaction' }, { status: 500 });
  }
}
