import { desc } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { featureRequests } from '@/db/schema';
import { buildFeatureInsights } from '@/lib/app/feedback-export';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';

const statusFilterSchema = z
  .enum(['all', 'submitted', 'under_review', 'planned', 'shipped', 'declined'])
  .default('all');
const areaFilterSchema = z
  .enum(['all', 'budgeting', 'transactions', 'analytics', 'ai_coach', 'mobile', 'integrations', 'general'])
  .default('all');

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const parsedStatus = statusFilterSchema.safeParse(req.nextUrl.searchParams.get('status') || 'all');
    const parsedArea = areaFilterSchema.safeParse(req.nextUrl.searchParams.get('area') || 'all');
    const statusFilter = parsedStatus.success ? parsedStatus.data : 'all';
    const areaFilter = parsedArea.success ? parsedArea.data : 'all';

    const allRows = await db
      .select()
      .from(featureRequests)
      .orderBy(desc(featureRequests.createdAt), desc(featureRequests.id));

    const insights = buildFeatureInsights(allRows);
    const filtered = allRows.filter(
      (row) =>
        (statusFilter === 'all' || row.status === statusFilter) &&
        (areaFilter === 'all' || row.area === areaFilter)
    );

    return NextResponse.json({
      requests: filtered,
      insights,
    });
  } catch (err) {
    return handleApiError(
      err,
      'GET /api/admin/feature-requests',
      'Failed to load admin feature requests'
    );
  }
}
