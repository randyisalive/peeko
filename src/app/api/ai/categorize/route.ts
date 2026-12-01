import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, transactions } from '@/db/schema';
import { callNineRouterChat, extractJsonFromLlmText } from '@/lib/ai/nine-router';
import { buildCategorizeMessages } from '@/lib/ai/prompts';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { fromMinor } from '@/lib/finance/currency';

const categorizeSchema = z.object({
  rows: z
    .array(
      z.object({
        index: z.number().int(),
        description: z.string(),
        amount: z.number(),
        type: z.enum(['income', 'expense', 'transfer']),
      })
    )
    .optional(),
  applyToDb: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = categorizeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid categorize payload' }, { status: 400 });
    }

    const allCats = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, user.id));
    const catList = allCats.map((c) => ({ id: c.id, name: c.name, type: c.type }));
    const validCatIds = new Set(allCats.map((c) => c.id));

    if (parsed.data.rows && parsed.data.rows.length > 0) {
      const messages = buildCategorizeMessages(parsed.data.rows.slice(0, 60), catList);
      const aiRes = await callNineRouterChat({
        userId: user.id,
        messages,
        task: 'fast',
        usageTask: 'categorize',
        temperature: 0.1,
      });
      if (!aiRes.ok) {
        return NextResponse.json({ error: aiRes.error }, { status: 502 });
      }

      const data = extractJsonFromLlmText<{
        mappings?: Array<{ index: number; categoryId: number }>;
      }>(aiRes.content);

      const mappings = (data?.mappings ?? []).filter((m) => validCatIds.has(m.categoryId));
      return NextResponse.json({ mappings });
    }

    const uncategorized = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          isNull(transactions.categoryId),
          isNull(transactions.deletedAt)
        )
      )
      .limit(50);

    if (uncategorized.length === 0) {
      return NextResponse.json({ updatedCount: 0, mappings: [] });
    }

    const promptRows = uncategorized.map((t, idx) => ({
      index: idx,
      description: t.description,
      amount: fromMinor(t.amount),
      type: t.type,
    }));

    const messages = buildCategorizeMessages(promptRows, catList);
    const aiRes = await callNineRouterChat({
      userId: user.id,
      messages,
      task: 'fast',
      usageTask: 'categorize',
      temperature: 0.1,
    });
    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: 502 });
    }

    const data = extractJsonFromLlmText<{
      mappings?: Array<{ index: number; categoryId: number }>;
    }>(aiRes.content);

    const mappings = (data?.mappings ?? []).filter((m) => validCatIds.has(m.categoryId));
    let updatedCount = 0;

    if (parsed.data.applyToDb) {
      for (const m of mappings) {
        const tx = uncategorized[m.index];
        if (!tx) continue;
        await db
          .update(transactions)
          .set({ categoryId: m.categoryId })
          .where(and(eq(transactions.id, tx.id), eq(transactions.userId, user.id)));
        updatedCount++;
      }
    }

    return NextResponse.json({ updatedCount, mappings });
  } catch (err) {
    return handleApiError(err, 'POST /api/ai/categorize', 'Failed to categorize transactions');
  }
}
