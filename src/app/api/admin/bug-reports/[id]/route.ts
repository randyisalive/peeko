import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { bugReports } from '@/db/schema';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';
import { deleteBugScreenshot } from '@/lib/sync/bug-attachments';

const patchAdminBugSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  adminNotes: z.string().max(4000).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (!Number.isFinite(reportId) || reportId <= 0) {
      return NextResponse.json({ error: 'Invalid bug report ID' }, { status: 400 });
    }

    const json = await req.json().catch(() => ({}));
    const parsed = patchAdminBugSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid update payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
    if (parsed.data.adminNotes !== undefined) updateData.adminNotes = parsed.data.adminNotes.trim();

    const [updated] = await db
      .update(bugReports)
      .set(updateData)
      .where(eq(bugReports.id, reportId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Bug report not found' }, { status: 404 });
    }

    return NextResponse.json({
      report: {
        id: updated.id,
        userId: updated.userId,
        reporterEmail: updated.reporterEmail,
        reporterName: updated.reporterName,
        title: updated.title,
        category: updated.category,
        severity: updated.severity,
        description: updated.description,
        pagePath: updated.pagePath,
        appVersion: updated.appVersion,
        viewport: updated.viewport,
        userAgent: updated.userAgent,
        status: updated.status,
        adminNotes: updated.adminNotes,
        hasScreenshot: Boolean(updated.screenshotStoredName),
        screenshotFileName: updated.screenshotFileName,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/admin/bug-reports/[id]', 'Failed to update bug report');
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (!Number.isFinite(reportId) || reportId <= 0) {
      return NextResponse.json({ error: 'Invalid bug report ID' }, { status: 400 });
    }

    const [deleted] = await db
      .delete(bugReports)
      .where(eq(bugReports.id, reportId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: 'Bug report not found' }, { status: 404 });
    }

    if (deleted.screenshotStoredName) {
      await deleteBugScreenshot(deleted.userId, deleted.screenshotStoredName).catch(() => {});
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/admin/bug-reports/[id]', 'Failed to delete bug report');
  }
}
