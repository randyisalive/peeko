import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';
import { callNineRouterChat } from '@/lib/ai/nine-router';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { loadAnnualReviewForWorkspace } from '@/lib/finance/annual-review-service';
import { fromMinor } from '@/lib/finance/currency';

const briefSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  compareStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  compareEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  profileId: z.number().int().min(0).optional(),
  model: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = briefSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid annual brief request' }, { status: 400 });
    }

    const { review, currency } = await loadAnnualReviewForWorkspace({
      userId: user.id,
      ...parsed.data,
    });

    const sanitizedPayload = {
      currency,
      period: `${review.startDate} to ${review.endDate}`,
      comparisonPeriod: `${review.compareStartDate} to ${review.compareEndDate}`,
      totals: {
        income: fromMinor(review.current.incomeMinor),
        expenses: fromMinor(review.current.expensesMinor),
        netCashFlow: fromMinor(review.current.netCashFlowMinor),
        savingsRatePct: review.current.savingsRatePct,
        incomeDeltaPct: review.deltas.incomeDeltaPct,
        expensesDeltaPct: review.deltas.expensesDeltaPct,
      },
      netWorthWaterfall: {
        startingNetWorth: fromMinor(review.netWorthWaterfall.startingNetWorthMinor),
        endingNetWorth: fromMinor(review.netWorthWaterfall.endingNetWorthMinor),
        debtPaydown: fromMinor(review.netWorthWaterfall.debtPaydownMinor),
        marketAndFxDelta: fromMinor(review.netWorthWaterfall.marketAndFxDeltaMinor),
      },
      fastestGrowingCategories: review.categoryGrowth.slice(0, 5).map((c) => ({
        name: c.name,
        current: fromMinor(c.currentMinor),
        previous: fromMinor(c.previousMinor),
        growthPct: c.growthPct,
      })),
      topMerchants: review.topMerchants.slice(0, 5).map((m) => ({
        merchant: m.merchant,
        total: fromMinor(m.totalMinor),
        count: m.count,
      })),
      topOverBudgetCategories: review.budgetVariance
        .filter((b) => b.varianceMinor < 0)
        .slice(0, 5)
        .map((b) => ({
          name: b.name,
          budgeted: fromMinor(b.budgetedMinor),
          actual: fromMinor(b.actualMinor),
          overBy: fromMinor(Math.abs(b.varianceMinor)),
        })),
    };

    const aiRes = await callNineRouterChat({
      userId: user.id,
      task: 'reasoning',
      usageTask: 'annual_brief',
      model: parsed.data.model,
      temperature: 0.25,
      messages: [
        {
          role: 'system',
          content:
            'You are Peeko, a concise, friendly, practical personal finance mascot and assistant. Write a clear Year-in-Review brief in markdown covering: 1) Key Wins, 2) Spending Shifts & Budget Leaks, 3) Net Worth Drivers, and 4) Three Concrete Goals for Next Year. Use only the sanitized summary figures provided.',
        },
        {
          role: 'user',
          content: `Summarize this sanitized annual financial review:\n${JSON.stringify(sanitizedPayload, null, 2)}`,
        },
      ],
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: 502 });
    }

    const [saved] = await db
      .insert(aiReports)
      .values({
        userId: user.id,
        month: review.endDate.slice(0, 7),
        reportType: 'annual_brief',
        model: aiRes.model,
        payloadJson: JSON.stringify(sanitizedPayload),
        responseJson: null,
        rawMarkdown: aiRes.content,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({
      brief: saved,
      markdown: aiRes.content,
      model: aiRes.model,
    });
  } catch (err) {
    return handleApiError(err, 'POST /api/ai/annual-brief', 'Failed to generate annual AI brief');
  }
}
