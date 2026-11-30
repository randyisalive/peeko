import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';

const applySchema = z.object({
  proposals: z
    .array(
      z.object({
        categoryId: z.number().int().positive(),
        suggestedMonthlyBudget: z.number().int().min(0),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = applySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid budget proposal payload' }, { status: 400 });
    }

    let updatedCount = 0;
    for (const item of parsed.data.proposals) {
      const [updated] = await db
        .update(categories)
        .set({ monthlyBudget: item.suggestedMonthlyBudget })
        .where(eq(categories.id, item.categoryId))
        .returning();
      if (updated) updatedCount++;
    }

    return NextResponse.json({ ok: true, updatedCount });
  } catch (err) {
    console.error('POST /api/ai/apply-budgets error:', err);
    return NextResponse.json({ error: 'Failed to apply budget proposals' }, { status: 500 });
  }
}
