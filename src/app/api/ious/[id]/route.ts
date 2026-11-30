import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { ious } from '@/db/schema';
import { deriveIouStatus } from '@/lib/finance/ious';

const patchIouSchema = z.object({
  personName: z.string().min(1).max(100).optional(),
  direction: z.enum(['owed_to_me', 'i_owe']).optional(),
  amount: z.number().int().positive().optional(),
  settledAmount: z.number().int().min(0).optional(),
  settleDeltaMinor: z.number().int().positive().optional(),
  markSettled: z.boolean().optional(),
  description: z.string().min(1).max(200).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const iouId = parseInt(id, 10);
    if (!Number.isFinite(iouId)) {
      return NextResponse.json({ error: 'Invalid IOU ID' }, { status: 400 });
    }

    const [existing] = await db.select().from(ious).where(eq(ious.id, iouId));
    if (!existing) {
      return NextResponse.json({ error: 'IOU not found' }, { status: 404 });
    }

    const json = await req.json();
    const parsed = patchIouSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid IOU update payload' }, { status: 400 });
    }

    const d = parsed.data;
    const nextAmount = d.amount ?? existing.amount;
    let nextSettled = d.settledAmount ?? existing.settledAmount;
    if (d.settleDeltaMinor !== undefined) {
      nextSettled = Math.min(nextAmount, existing.settledAmount + d.settleDeltaMinor);
    }
    if (d.markSettled) {
      nextSettled = nextAmount;
    }
    nextSettled = Math.min(nextAmount, Math.max(0, nextSettled));
    const nextStatus = deriveIouStatus(nextAmount, nextSettled);

    const [updated] = await db
      .update(ious)
      .set({
        personName: d.personName !== undefined ? d.personName.trim() : existing.personName,
        direction: d.direction ?? existing.direction,
        amount: nextAmount,
        settledAmount: nextSettled,
        status: nextStatus,
        description: d.description !== undefined ? d.description.trim() : existing.description,
        dueDate: d.dueDate !== undefined ? d.dueDate : existing.dueDate,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(ious.id, iouId))
      .returning();

    return NextResponse.json({ iou: updated });
  } catch (err) {
    console.error('PATCH /api/ious/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update IOU' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const iouId = parseInt(id, 10);
    if (!Number.isFinite(iouId)) {
      return NextResponse.json({ error: 'Invalid IOU ID' }, { status: 400 });
    }
    await db.delete(ious).where(eq(ious.id, iouId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/ious/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete IOU' }, { status: 500 });
  }
}
