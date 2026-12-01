import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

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
    const user = await requireUser(req);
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
        .where(and(eq(categories.id, item.categoryId), eq(categories.userId, user.id)))
        .returning();
      if (updated) updatedCount++;
    }

    return NextResponse.json({ ok: true, updatedCount });
  } catch (err) {
    return handleApiError(err, 'POST /api/ai/apply-budgets', 'Failed to apply budget proposals');
  }
}
