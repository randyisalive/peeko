import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { ious } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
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
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const iouId = parseInt(id, 10);
    if (!Number.isFinite(iouId)) {
      return NextResponse.json({ error: 'Invalid IOU ID' }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(ious)
      .where(and(eq(ious.id, iouId), eq(ious.userId, user.id)));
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
      .where(and(eq(ious.id, iouId), eq(ious.userId, user.id)))
      .returning();

    return NextResponse.json({ iou: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/ious/[id]', 'Failed to update IOU');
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
    const iouId = parseInt(id, 10);
    if (!Number.isFinite(iouId)) {
      return NextResponse.json({ error: 'Invalid IOU ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(ious)
      .where(and(eq(ious.id, iouId), eq(ious.userId, user.id)))
      .returning({ id: ious.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'IOU not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/ious/[id]', 'Failed to delete IOU');
  }
}
