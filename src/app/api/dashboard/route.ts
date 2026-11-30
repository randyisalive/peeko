import { NextRequest, NextResponse } from 'next/server';
import { getMonthlyDashboardData } from '@/lib/finance/dashboard-service';

export async function GET(req: NextRequest) {
  try {
    const month = req.nextUrl.searchParams.get('month') ?? undefined;
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    let profileId: number | 'all' | undefined;
    if (rawProfile === 'all' || rawProfile === '0') {
      profileId = 'all';
    } else if (rawProfile) {
      const parsed = parseInt(rawProfile, 10);
      if (Number.isFinite(parsed) && parsed > 0) profileId = parsed;
    }
    const data = await getMonthlyDashboardData(month, profileId);
    return NextResponse.json(data);
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    return NextResponse.json({ error: 'Failed to load dashboard data' }, { status: 500 });
  }
}
