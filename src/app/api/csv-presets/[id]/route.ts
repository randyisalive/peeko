import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { csvPresets } from '@/db/schema';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const presetId = parseInt(id, 10);
    if (!Number.isFinite(presetId)) {
      return NextResponse.json({ error: 'Invalid preset ID' }, { status: 400 });
    }
    await db.delete(csvPresets).where(eq(csvPresets.id, presetId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/csv-presets/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete preset' }, { status: 500 });
  }
}
