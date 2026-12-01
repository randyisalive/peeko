import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { csvPresets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const presetId = parseInt(id, 10);
    if (!Number.isFinite(presetId)) {
      return NextResponse.json({ error: 'Invalid preset ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(csvPresets)
      .where(and(eq(csvPresets.id, presetId), eq(csvPresets.userId, user.id)))
      .returning({ id: csvPresets.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Preset not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/csv-presets/[id]', 'Failed to delete preset');
  }
}
