import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db
      .select()
      .from(aiReports)
      .orderBy(desc(aiReports.createdAt))
      .limit(30);

    const parsed = rows.map((r) => ({
      ...r,
      structured: r.responseJson ? JSON.parse(r.responseJson) : null,
    }));
    return NextResponse.json({ reports: parsed });
  } catch (err) {
    console.error('GET /api/ai/reports error:', err);
    return NextResponse.json({ error: 'Failed to load AI reports' }, { status: 500 });
  }
}
