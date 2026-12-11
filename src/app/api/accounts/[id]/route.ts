import { lockRefundLinks, RefundLinkError, validateRefundLinks } from '@/lib/finance/refund-links';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const patchAccountSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  type: z.enum(['cash', 'checking', 'savings', 'investment', 'credit_card']).optional(),
  balance: z.number().int().optional(),
  currency: z.string().max(10).optional(),
  creditLimit: z.number().int().min(0).optional(),
  statementClosingDay: z.number().int().min(1).max(31).nullable().optional(),
  paymentDueDay: z.number().int().min(1).max(31).nullable().optional(),
  isLiquid: z.boolean().optional(),
  institution: z.string().max(100).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const accId = parseInt(id, 10);
    if (!Number.isFinite(accId)) {
      return NextResponse.json({ error: 'Invalid account ID' }, { status: 400 });
    }

    const json = await req.json();
    const parsed = patchAccountSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid account update' }, { status: 400 });
    }

    const payload = { ...parsed.data };
    if (payload.currency !== undefined) {
      payload.currency = payload.currency.trim().toUpperCase();
    }

    const [updated] = await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const rows = await tx
        .update(accounts)
        .set({ ...payload, updatedAt: new Date().toISOString() })
        .where(and(eq(accounts.id, accId), eq(accounts.userId, user.id)))
        .returning();
      if (payload.currency !== undefined) await validateRefundLinks(tx, user.id);
      return rows;
    });

    if (!updated) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot(user.id);
    return NextResponse.json({ account: updated });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'PATCH /api/accounts/[id]', 'Failed to update account');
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
    const accId = parseInt(id, 10);
    if (!Number.isFinite(accId)) {
      return NextResponse.json({ error: 'Invalid account ID' }, { status: 400 });
    }
    const deleted = await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const rows = await tx
        .delete(accounts)
        .where(and(eq(accounts.id, accId), eq(accounts.userId, user.id)))
        .returning({ id: accounts.id });
      if (rows.length > 0) await validateRefundLinks(tx, user.id);
      return rows;
    });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot(user.id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'DELETE /api/accounts/[id]', 'Failed to delete account');
  }
}
