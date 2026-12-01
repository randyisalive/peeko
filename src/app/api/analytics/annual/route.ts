import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { loadAnnualReviewForWorkspace } from '@/lib/finance/annual-review-service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const sp = req.nextUrl.searchParams;
    const profileParam = sp.get('profileId');
    const parsedProfile = profileParam !== null ? parseInt(profileParam, 10) : NaN;

    const result = await loadAnnualReviewForWorkspace({
      userId: user.id,
      startDate: sp.get('start'),
      endDate: sp.get('end'),
      compareStartDate: sp.get('compareStart'),
      compareEndDate: sp.get('compareEnd'),
      profileId: Number.isFinite(parsedProfile) ? parsedProfile : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, 'GET /api/analytics/annual', 'Failed to generate annual review');
  }
}
