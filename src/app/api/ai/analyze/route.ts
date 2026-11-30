import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { aiReports } from '@/db/schema';
import { callNineRouterChat, extractJsonFromLlmText } from '@/lib/ai/nine-router';
import { buildMonthlyBreakdownMessages, type StructuredBreakdownResponse } from '@/lib/ai/prompts';
import { buildFinancialSummaryForMonth } from '@/lib/ai/summary-builder';

const analyzeSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  model: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = analyzeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid analyze request' }, { status: 400 });
    }

    const { summary, estimatedTokens } = await buildFinancialSummaryForMonth(parsed.data.month);
    const messages = buildMonthlyBreakdownMessages(summary);
    const aiRes = await callNineRouterChat({
      messages,
      model: parsed.data.model,
      task: 'reasoning',
      usageTask: 'breakdown',
      temperature: 0.25,
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: 502 });
    }

    const structured = extractJsonFromLlmText<StructuredBreakdownResponse>(aiRes.content);
    const [saved] = await db
      .insert(aiReports)
      .values({
        month: summary.period,
        reportType: 'monthly_breakdown',
        model: aiRes.model,
        payloadJson: JSON.stringify(summary),
        responseJson: structured ? JSON.stringify(structured) : null,
        rawMarkdown: aiRes.content,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({
      report: {
        ...saved,
        structured,
        estimatedTokens,
      },
    });
  } catch (err) {
    console.error('POST /api/ai/analyze error:', err);
    return NextResponse.json({ error: 'Failed to generate AI financial analysis' }, { status: 500 });
  }
}
