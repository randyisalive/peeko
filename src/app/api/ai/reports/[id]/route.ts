import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (!Number.isFinite(reportId)) {
      return NextResponse.json({ error: 'Invalid report ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(aiReports)
      .where(and(eq(aiReports.id, reportId), eq(aiReports.userId, user.id)))
      .returning({ id: aiReports.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/ai/reports/[id]', 'Failed to delete report');
  }
}
