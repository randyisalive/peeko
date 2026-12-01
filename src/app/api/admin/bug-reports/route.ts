import { desc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { bugReports } from '@/db/schema';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';

const statusFilterSchema = z.enum(['all', 'open', 'in_progress', 'resolved', 'closed']).default('all');

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const parsedStatus = statusFilterSchema.safeParse(
      req.nextUrl.searchParams.get('status') || 'all'
    );
    const statusFilter = parsedStatus.success ? parsedStatus.data : 'all';

    const allRows = await db
      .select()
      .from(bugReports)
      .orderBy(desc(bugReports.createdAt), desc(bugReports.id));

    const counts = {
      all: allRows.length,
      open: 0,
      in_progress: 0,
      resolved: 0,
      closed: 0,
    };

    for (const row of allRows) {
      if (row.status === 'open') counts.open += 1;
      else if (row.status === 'in_progress') counts.in_progress += 1;
      else if (row.status === 'resolved') counts.resolved += 1;
      else if (row.status === 'closed') counts.closed += 1;
    }

    const filtered =
      statusFilter === 'all' ? allRows : allRows.filter((row) => row.status === statusFilter);

    return NextResponse.json({
      reports: filtered.map((row) => ({
        id: row.id,
        userId: row.userId,
        reporterEmail: row.reporterEmail,
        reporterName: row.reporterName,
        title: row.title,
        category: row.category,
        severity: row.severity,
        description: row.description,
        pagePath: row.pagePath,
        appVersion: row.appVersion,
        viewport: row.viewport,
        userAgent: row.userAgent,
        status: row.status,
        adminNotes: row.adminNotes,
        hasScreenshot: Boolean(row.screenshotStoredName),
        screenshotFileName: row.screenshotFileName,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      counts,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/admin/bug-reports', 'Failed to load admin bug reports');
  }
}
