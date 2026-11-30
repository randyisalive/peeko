import { NextRequest, NextResponse } from 'next/server';
import { getMonthlyDashboardData } from '@/lib/finance/dashboard-service';

export async function GET(req: NextRequest) {
  try {
    const month = req.nextUrl.searchParams.get('month') ?? undefined;
    const data = await getMonthlyDashboardData(month);
    return NextResponse.json(data);
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    return NextResponse.json({ error: 'Failed to load dashboard data' }, { status: 500 });
  }
}
