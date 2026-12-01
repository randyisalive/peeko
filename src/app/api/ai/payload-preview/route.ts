import { NextRequest, NextResponse } from 'next/server';
import { buildFinancialSummaryForMonth } from '@/lib/ai/summary-builder';
import { handleApiError, requireUser } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const month = req.nextUrl.searchParams.get('month') ?? undefined;
    const { summary, estimatedTokens } = await buildFinancialSummaryForMonth(user.id, month);
    return NextResponse.json({ summary, estimatedTokens });
  } catch (err) {
    return handleApiError(err, 'GET /api/ai/payload-preview', 'Failed to build payload preview');
  }
}
