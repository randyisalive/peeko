import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts } from '@/db/schema';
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

    const [updated] = await db
      .update(accounts)
      .set({ ...payload, updatedAt: new Date().toISOString() })
      .where(eq(accounts.id, accId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ account: updated });
  } catch (err) {
    console.error('PATCH /api/accounts/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update account' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const accId = parseInt(id, 10);
    if (!Number.isFinite(accId)) {
      return NextResponse.json({ error: 'Invalid account ID' }, { status: 400 });
    }
    await db.delete(accounts).where(eq(accounts.id, accId));
    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/accounts/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
