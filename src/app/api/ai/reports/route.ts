import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(aiReports)
      .where(eq(aiReports.userId, user.id))
      .orderBy(desc(aiReports.createdAt))
      .limit(30);

    const parsed = rows.map((r) => ({
      ...r,
      structured: r.responseJson ? JSON.parse(r.responseJson) : null,
    }));
    return NextResponse.json({ reports: parsed });
  } catch (err) {
    return handleApiError(err, 'GET /api/ai/reports', 'Failed to load AI reports');
  }
}
