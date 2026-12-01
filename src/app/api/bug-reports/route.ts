import { desc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { bugReports } from '@/db/schema';
import { APP_VERSION } from '@/lib/app/releases';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { notifyAdminBugWebhook, saveBugScreenshot } from '@/lib/sync/bug-attachments';

const createBugSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  category: z.enum(['bug', 'ui', 'performance', 'feature']).default('bug'),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  description: z.string().trim().min(5, 'Please describe what happened').max(4000),
  pagePath: z.string().trim().max(300).optional().default(''),
  viewport: z.string().trim().max(60).optional().default(''),
  appVersion: z.string().trim().max(40).optional().default(APP_VERSION),
});

function serializeReport(row: typeof bugReports.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    severity: row.severity,
    description: row.description,
    pagePath: row.pagePath,
    appVersion: row.appVersion,
    viewport: row.viewport,
    status: row.status,
    adminNotes: row.adminNotes,
    hasScreenshot: Boolean(row.screenshotStoredName),
    screenshotFileName: row.screenshotFileName,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();

    const rows = await db
      .select()
      .from(bugReports)
      .where(eq(bugReports.userId, user.id))
      .orderBy(desc(bugReports.createdAt), desc(bugReports.id));

    return NextResponse.json({ reports: rows.map(serializeReport) });
  } catch (err) {
    return handleApiError(err, 'GET /api/bug-reports', 'Failed to load your bug reports');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();

    const contentType = req.headers.get('content-type') || '';
    let payloadRaw: Record<string, unknown> = {};
    let fileEntry: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      payloadRaw = {
        title: formData.get('title') ?? '',
        category: formData.get('category') || 'bug',
        severity: formData.get('severity') || 'medium',
        description: formData.get('description') ?? '',
        pagePath: formData.get('pagePath') ?? '',
        viewport: formData.get('viewport') ?? '',
        appVersion: formData.get('appVersion') || APP_VERSION,
      };
      const maybeFile = formData.get('screenshot');
      if (maybeFile instanceof File && maybeFile.size > 0) {
        fileEntry = maybeFile;
      }
    } else {
      const json = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      payloadRaw = json;
    }

    const parsed = createBugSchema.safeParse(payloadRaw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid bug report payload';
      return NextResponse.json(
        { error: firstIssue, details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    let screenshotStoredName: string | null = null;
    let screenshotMimeType: string | null = null;
    let screenshotFileName: string | null = null;

    if (fileEntry) {
      try {
        const buffer = Buffer.from(await fileEntry.arrayBuffer());
        const saved = await saveBugScreenshot({
          userId: user.id,
          originalName: fileEntry.name || 'screenshot.png',
          mimeType: fileEntry.type || 'application/octet-stream',
          buffer,
        });
        screenshotStoredName = saved.storedName;
        screenshotMimeType = fileEntry.type;
        screenshotFileName = saved.sanitizedFileName;
      } catch (fileErr) {
        return NextResponse.json(
          { error: fileErr instanceof Error ? fileErr.message : 'Invalid screenshot file' },
          { status: 400 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);

    const [created] = await db
      .insert(bugReports)
      .values({
        userId: user.id,
        reporterEmail: user.email,
        reporterName: user.name,
        title: parsed.data.title,
        category: parsed.data.category,
        severity: parsed.data.severity,
        description: parsed.data.description,
        pagePath: parsed.data.pagePath,
        appVersion: parsed.data.appVersion || APP_VERSION,
        viewport: parsed.data.viewport,
        userAgent,
        screenshotStoredName,
        screenshotMimeType,
        screenshotFileName,
        status: 'open',
        adminNotes: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    void notifyAdminBugWebhook({
      id: created.id,
      title: created.title,
      severity: created.severity,
      category: created.category,
      reporterEmail: created.reporterEmail,
      pagePath: created.pagePath,
      appVersion: created.appVersion,
    });

    return NextResponse.json({ report: serializeReport(created) }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/bug-reports', 'Failed to submit bug report');
  }
}
