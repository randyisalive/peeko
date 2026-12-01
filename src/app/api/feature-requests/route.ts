import { desc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { featureRequests } from '@/db/schema';
import { APP_VERSION } from '@/lib/app/releases';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { notifyAdminFeatureWebhook } from '@/lib/sync/bug-attachments';

const createFeatureSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  area: z
    .enum(['budgeting', 'transactions', 'analytics', 'ai_coach', 'mobile', 'integrations', 'general'])
    .default('general'),
  priority: z.enum(['nice_to_have', 'important', 'must_have']).default('nice_to_have'),
  useCase: z.string().trim().min(5, 'Please describe the problem or use case').max(4000),
  pagePath: z.string().trim().max(300).optional().default(''),
  appVersion: z.string().trim().max(40).optional().default(APP_VERSION),
});

function serializeUserFeatureRequest(row: typeof featureRequests.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    area: row.area,
    priority: row.priority,
    useCase: row.useCase,
    pagePath: row.pagePath,
    appVersion: row.appVersion,
    status: row.status,
    adminNotes: row.adminNotes,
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
      .from(featureRequests)
      .where(eq(featureRequests.userId, user.id))
      .orderBy(desc(featureRequests.createdAt), desc(featureRequests.id));

    return NextResponse.json({ requests: rows.map(serializeUserFeatureRequest) });
  } catch (err) {
    return handleApiError(err, 'GET /api/feature-requests', 'Failed to load feature requests');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();

    const json = await req.json().catch(() => ({}));
    const parsed = createFeatureSchema.safeParse(json);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid feature request payload';
      return NextResponse.json(
        { error: firstIssue, details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const [created] = await db
      .insert(featureRequests)
      .values({
        userId: user.id,
        requesterEmail: user.email,
        requesterName: user.name,
        title: parsed.data.title,
        area: parsed.data.area,
        priority: parsed.data.priority,
        useCase: parsed.data.useCase,
        pagePath: parsed.data.pagePath,
        appVersion: parsed.data.appVersion || APP_VERSION,
        status: 'submitted',
        adminNotes: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    void notifyAdminFeatureWebhook({
      id: created.id,
      title: created.title,
      area: created.area,
      priority: created.priority,
      requesterEmail: created.requesterEmail,
      pagePath: created.pagePath,
      appVersion: created.appVersion,
    });

    return NextResponse.json({ request: serializeUserFeatureRequest(created) }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/feature-requests', 'Failed to submit feature request');
  }
}
