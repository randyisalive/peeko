import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { holdings } from '@/db/schema';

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
    const payload = { ...parsed.data, updatedAt: new Date().toISOString() };
    if (payload.symbol) payload.symbol = payload.symbol.trim().toUpperCase();
    if (payload.currency !== undefined) payload.currency = payload.currency.trim().toUpperCase();

    const [updated] = await db
      .update(holdings)
      .set(payload)
      .where(eq(holdings.id, hId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Holding not found' }, { status: 404 });
    }
    return NextResponse.json({ holding: updated });
  } catch (err) {
    console.error('PATCH /api/holdings/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update holding' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const hId = parseInt(id, 10);
    if (!Number.isFinite(hId)) {
      return NextResponse.json({ error: 'Invalid holding ID' }, { status: 400 });
    }
    await db.delete(holdings).where(eq(holdings.id, hId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/holdings/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete holding' }, { status: 500 });
  }
}
