import { and, desc, eq, isNull } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { lockRefundLinks, RefundLinkError, refundCurrencies, validateRefundLinks } from '@/lib/finance/refund-links';
import { refundAmounts } from '@/lib/finance/refund-math';

type Context = { params: Promise<{ id: string }> };
const idSchema = z.coerce.number().int().positive().max(2147483647);
const payloadSchema = z.object({ purchaseId: z.number().int().positive().max(2147483647).nullable() }).strict();

export async function GET(req: NextRequest, context: Context) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const id = idSchema.safeParse((await context.params).id);
    if (!id.success) return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    const profileId = await getUserActiveProfileId(user.id);
    const scope = and(eq(transactions.userId, user.id), eq(transactions.profileId, profileId));
    const [row] = await db.select().from(transactions)
      .where(and(scope, eq(transactions.id, id.data), isNull(transactions.deletedAt)));
    if (!row) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });

    const currencyOf = await refundCurrencies(db, user.id);
    const currency = currencyOf(row);
    if (row.type === 'expense') {
      const refunds = await db.select({ amount: transactions.amount, deletedAt: transactions.deletedAt })
        .from(transactions).where(and(scope, eq(transactions.refundOfTransactionId, row.id)));
      const { original, refunded, netPaid } = refundAmounts(row.amount, refunds);
      return NextResponse.json({ currency, original, refunded, netPaid });
    }

    if (row.refundOfTransactionId !== null) {
      const [purchase] = await db.select({ description: transactions.description, deletedAt: transactions.deletedAt })
        .from(transactions).where(and(scope, eq(transactions.id, row.refundOfTransactionId)));
      return NextResponse.json({ currency, purchase });
    }

    const expenses = await db.select().from(transactions)
      .where(and(scope, eq(transactions.type, 'expense'), isNull(transactions.deletedAt)))
      .orderBy(desc(transactions.date), desc(transactions.id));
    return NextResponse.json({
      currency,
      candidates: expenses.filter((expense) => expense.amount >= row.amount && currencyOf(expense) === currency)
        .map(({ id, description, date, amount }) => ({ id, description, date, amount })),
    });
  } catch (err) {
    return handleApiError(err, 'GET transaction refund', 'Failed to load refund details');
  }
}

export async function PATCH(req: NextRequest, context: Context) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const id = idSchema.safeParse((await context.params).id);
    const payload = payloadSchema.safeParse(await req.json().catch(() => null));
    if (!id.success || !payload.success) return NextResponse.json({ error: 'Invalid refund link' }, { status: 400 });
    const { purchaseId } = payload.data;
    const profileId = await getUserActiveProfileId(user.id);
    const scope = and(eq(transactions.userId, user.id), eq(transactions.profileId, profileId), isNull(transactions.deletedAt));

    return await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const [refund] = await tx.select().from(transactions).where(and(scope, eq(transactions.id, id.data)));
      if (!refund) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
      if (purchaseId !== null) {
        const [purchase] = await tx.select().from(transactions).where(and(scope, eq(transactions.id, purchaseId)));
        if (!purchase) return NextResponse.json({ error: 'Purchase not found in this profile' }, { status: 404 });
      }
      await tx.update(transactions).set({ refundOfTransactionId: purchaseId })
        .where(and(scope, eq(transactions.id, refund.id)));
      await validateRefundLinks(tx, user.id);
      return NextResponse.json({ purchaseId });
    });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'PATCH transaction refund', 'Failed to save refund link');
  }
}
