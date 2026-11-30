import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (!Number.isFinite(reportId)) {
      return NextResponse.json({ error: 'Invalid report ID' }, { status: 400 });
    }
    await db.delete(aiReports).where(eq(aiReports.id, reportId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/ai/reports/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete report' }, { status: 500 });
  }
}
