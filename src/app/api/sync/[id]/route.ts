import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';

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
