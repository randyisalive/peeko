import { NextRequest, NextResponse } from 'next/server';
import { buildFinancialSummaryForMonth } from '@/lib/ai/summary-builder';

export async function GET(req: NextRequest) {
  try {
    const month = req.nextUrl.searchParams.get('month') ?? undefined;
    const { summary, estimatedTokens } = await buildFinancialSummaryForMonth(month);
    return NextResponse.json({ summary, estimatedTokens });
  } catch (err) {
    console.error('GET /api/ai/payload-preview error:', err);
    return NextResponse.json({ error: 'Failed to build payload preview' }, { status: 500 });
  }
}
