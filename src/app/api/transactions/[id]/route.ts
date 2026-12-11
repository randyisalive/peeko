import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { transactions, transactionSplits } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  applyTransactionEffects,
  syncCurrentNetWorthSnapshot,
} from '@/lib/finance/ledger';
import { lockRefundLinks, RefundLinkError, validateRefundLinks } from '@/lib/finance/refund-links';
import { softDeleteTransactionsByIds } from '@/lib/finance/trash';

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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const txId = parseInt(id, 10);
    if (!Number.isFinite(txId)) {
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, txId),
          eq(transactions.userId, user.id),
          isNull(transactions.deletedAt)
        )
      );
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    return NextResponse.json({ transaction: existing });
  } catch (err) {
    return handleApiError(err, 'GET /api/transactions/[id]', 'Failed to load transaction');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const txId = parseInt(id, 10);
    if (!Number.isFinite(txId)) {
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const [existing] = await tx
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.id, txId),
            eq(transactions.userId, user.id),
            isNull(transactions.deletedAt)
          )
        );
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

      const nextType = d.type ?? existing.type;
      const nextCategoryId =
        d.splits && d.splits.length > 0
          ? d.splits[0].categoryId
          : d.categoryId !== undefined
            ? d.categoryId
            : existing.categoryId;
      const nextAccountId = d.accountId !== undefined ? d.accountId : existing.accountId;
      const nextToAccountId =
        nextType === 'transfer'
          ? d.toAccountId !== undefined
            ? d.toAccountId
            : existing.toAccountId
          : null;
      const nextLoanId =
        nextType === 'income' ? null : (d.loanId !== undefined ? d.loanId : existing.loanId);
      const nextGoalId = d.goalId !== undefined ? d.goalId : existing.goalId;

      if (
        nextType === 'transfer' &&
        nextAccountId &&
        nextToAccountId &&
        nextAccountId === nextToAccountId
      ) {
        return NextResponse.json(
          { error: 'Source and destination accounts must be different.' },
          { status: 400 }
        );
      }

      const refError = await validateOwnedReferences(user.id, {
        categoryId: nextCategoryId,
        accountId: nextAccountId,
        toAccountId: nextToAccountId,
        loanId: nextLoanId,
        goalId: nextGoalId,
      });
      if (refError) {
        return NextResponse.json({ error: refError }, { status: 404 });
      }
      if (d.splits) {
        for (const sp of d.splits) {
          if (sp.categoryId !== null) {
            const spErr = await validateOwnedReferences(user.id, { categoryId: sp.categoryId });
            if (spErr) return NextResponse.json({ error: spErr }, { status: 404 });
          }
        }
      }

      await applyTransactionEffects(user.id, existing, -1, tx);

      const [updated] = await tx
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
          categoryId: nextCategoryId,
          accountId: nextAccountId,
          toAccountId: nextToAccountId,
          loanId: nextLoanId,
          goalId: nextGoalId,
        })
        .where(and(eq(transactions.id, txId), eq(transactions.userId, user.id)))
        .returning();

      if (d.splits !== undefined) {
        await tx
          .delete(transactionSplits)
          .where(
            and(
              eq(transactionSplits.transactionId, txId),
              eq(transactionSplits.userId, user.id)
            )
          );
        if (d.splits.length > 0) {
          await tx.insert(transactionSplits).values(
            d.splits.map((sp) => ({
              userId: user.id,
              transactionId: txId,
              categoryId: sp.categoryId,
              amount: sp.amount,
              note: sp.note,
            }))
          );
        }
      }

      await validateRefundLinks(tx, user.id);
      await applyTransactionEffects(user.id, updated, 1, tx);

      return NextResponse.json({ transaction: updated });
    });
    if (result.ok) await syncCurrentNetWorthSnapshot(user.id);
    return result;
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'PATCH /api/transactions/[id]', 'Failed to update transaction');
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
    const txId = parseInt(id, 10);
    if (!Number.isFinite(txId)) {
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, txId),
          eq(transactions.userId, user.id),
          isNull(transactions.deletedAt)
        )
      );
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const result = await softDeleteTransactionsByIds(user.id, [txId]);

    return NextResponse.json({
      deleted: true,
      softDeletedIds: result.softDeletedIds,
      impactedStatementReviews: result.impactedStatementReviews,
    });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/transactions/[id]', 'Failed to delete transaction');
  }
}
