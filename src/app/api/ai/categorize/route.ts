import { NextRequest, NextResponse } from 'next/server';
import { eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, transactions } from '@/db/schema';
import { callNineRouterChat, extractJsonFromLlmText } from '@/lib/ai/nine-router';
import { buildCategorizeMessages } from '@/lib/ai/prompts';
import { fromMinor } from '@/lib/finance/currency';

const categorizeSchema = z.object({
  // Either pass candidate rows (e.g. from CSV import) or leave empty to categorize existing uncategorized DB transactions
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
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = categorizeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid categorize payload' }, { status: 400 });
    }

    const allCats = await db.select().from(categories);
    const catList = allCats.map((c) => ({ id: c.id, name: c.name, type: c.type }));
    const validCatIds = new Set(allCats.map((c) => c.id));

    if (parsed.data.rows && parsed.data.rows.length > 0) {
      const messages = buildCategorizeMessages(parsed.data.rows.slice(0, 60), catList);
      const aiRes = await callNineRouterChat({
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

    // Categorize uncategorized transactions in SQLite
    const uncategorized = await db
      .select()
      .from(transactions)
      .where(isNull(transactions.categoryId))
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
          .where(eq(transactions.id, tx.id));
        updatedCount++;
      }
    }

    return NextResponse.json({ updatedCount, mappings });
  } catch (err) {
    console.error('POST /api/ai/categorize error:', err);
    return NextResponse.json({ error: 'Failed to categorize transactions' }, { status: 500 });
  }
}
