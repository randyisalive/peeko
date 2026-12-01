import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDbReady } from '@/db';
import { bugReports } from '@/db/schema';
import { isAdminEmail } from '@/lib/auth/admin';
import { forbiddenResponse, handleApiError, requireUser } from '@/lib/auth/session';
import { readBugScreenshot } from '@/lib/sync/bug-attachments';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();

    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (!Number.isFinite(reportId) || reportId <= 0) {
      return NextResponse.json({ error: 'Invalid bug report ID' }, { status: 400 });
    }

    const [report] = await db.select().from(bugReports).where(eq(bugReports.id, reportId));
    if (!report) {
      return NextResponse.json({ error: 'Bug report not found' }, { status: 404 });
    }

    const isOwner = report.userId === user.id;
    const isAdmin = isAdminEmail(user.email);
    if (!isOwner && !isAdmin) {
      return forbiddenResponse('You do not have permission to view this screenshot');
    }

    if (!report.screenshotStoredName) {
      return NextResponse.json({ error: 'No screenshot attached to this report' }, { status: 404 });
    }

    const bytes = await readBugScreenshot(report.userId, report.screenshotStoredName);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': report.screenshotMimeType || 'image/png',
        'Content-Disposition': `inline; filename="${report.screenshotFileName || 'screenshot.png'}"`,
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return NextResponse.json({ error: 'Screenshot file missing on disk' }, { status: 404 });
    }
    return handleApiError(err, 'GET /api/bug-reports/[id]/screenshot', 'Failed to read screenshot');
  }
}
