import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { getMonthlyDashboardData } from '@/lib/finance/dashboard-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const month = req.nextUrl.searchParams.get('month') ?? undefined;
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    let profileId: number | 'all' | undefined;
    if (rawProfile === 'all' || rawProfile === '0') {
      profileId = 'all';
    } else if (rawProfile) {
      const parsed = parseInt(rawProfile, 10);
      if (Number.isFinite(parsed) && parsed > 0) profileId = parsed;
    }
    const data = await getMonthlyDashboardData(user.id, month, profileId);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, 'GET /api/dashboard', 'Failed to load dashboard data');
  }
}
