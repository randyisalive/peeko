import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { holdings } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';

const patchHoldingSchema = z.object({
  accountId: z.number().int().positive().nullable().optional(),
  symbol: z.string().min(1).max(20).optional(),
  name: z.string().min(1).max(120).optional(),
  assetClass: z.enum(['etf', 'stock', 'bond', 'crypto', 'property', 'cash', 'other']).optional(),
  quantity: z.number().positive().optional(),
  costBasis: z.number().int().min(0).optional(),
  marketValue: z.number().int().min(0).optional(),
  targetAllocationPct: z.number().min(0).max(100).optional(),
  currency: z.string().max(10).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const hId = parseInt(id, 10);
    if (!Number.isFinite(hId)) {
      return NextResponse.json({ error: 'Invalid holding ID' }, { status: 400 });
    }
    const json = await req.json();
    const parsed = patchHoldingSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid holding update' }, { status: 400 });
    }
    const refErr = await validateOwnedReferences(user.id, { accountId: parsed.data.accountId });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const payload = { ...parsed.data, updatedAt: new Date().toISOString() };
    if (payload.symbol) payload.symbol = payload.symbol.trim().toUpperCase();
    if (payload.currency !== undefined) payload.currency = payload.currency.trim().toUpperCase();

    const [updated] = await db
      .update(holdings)
      .set(payload)
      .where(and(eq(holdings.id, hId), eq(holdings.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Holding not found' }, { status: 404 });
    }
    return NextResponse.json({ holding: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/holdings/[id]', 'Failed to update holding');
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
    const hId = parseInt(id, 10);
    if (!Number.isFinite(hId)) {
      return NextResponse.json({ error: 'Invalid holding ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(holdings)
      .where(and(eq(holdings.id, hId), eq(holdings.userId, user.id)))
      .returning({ id: holdings.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Holding not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/holdings/[id]', 'Failed to delete holding');
  }
}
