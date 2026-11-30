import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';

const patchSyncSchema = z.object({
  schedule: z.enum(['manual', 'daily', 'weekly']).optional(),
  name: z.string().min(1).max(100).optional(),
  encryptBackup: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const targetId = parseInt(id, 10);
    if (!Number.isFinite(targetId)) {
      return NextResponse.json({ error: 'Invalid sync target ID' }, { status: 400 });
    }
    const json = await req.json();
    const parsed = patchSyncSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid sync update' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.schedule !== undefined) updateData.schedule = parsed.data.schedule;
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name.trim();
    if (parsed.data.encryptBackup !== undefined) updateData.encryptBackup = parsed.data.encryptBackup;

    const [updated] = await db
      .update(syncTargets)
      .set(updateData)
      .where(eq(syncTargets.id, targetId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Sync target not found' }, { status: 404 });
    }

    return NextResponse.json({
      target: {
        ...updated,
        hasSecret: updated.secret.length > 0,
        secret: updated.secret ? '••••••••' : '',
      },
    });
  } catch (err) {
    console.error('PATCH /api/sync/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update sync target' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const targetId = parseInt(id, 10);
    if (!Number.isFinite(targetId)) {
      return NextResponse.json({ error: 'Invalid sync target ID' }, { status: 400 });
    }
    await db.delete(syncTargets).where(eq(syncTargets.id, targetId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/sync/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete sync target' }, { status: 500 });
  }
}
