import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { categoryBudgetOverrides } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { shiftYearMonth } from '@/lib/finance/budget-overrides';

const copySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  profileId: z.number().int().positive().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = copySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid target month' }, { status: 400 });
    }

    const profileId =
      parsed.data.profileId && parsed.data.profileId > 0
        ? parsed.data.profileId
        : await getUserActiveProfileId(user.id);

    const prevMonth = shiftYearMonth(parsed.data.month, -1);
    const prevOverrides = await db
      .select()
      .from(categoryBudgetOverrides)
      .where(
        and(
          eq(categoryBudgetOverrides.userId, user.id),
          eq(categoryBudgetOverrides.profileId, profileId),
          eq(categoryBudgetOverrides.month, prevMonth)
        )
      );

    if (prevOverrides.length === 0) {
      return NextResponse.json({ copiedCount: 0, previousMonth: prevMonth });
    }

    const nowIso = new Date().toISOString();
    for (const ov of prevOverrides) {
      await db
        .insert(categoryBudgetOverrides)
        .values({
          userId: user.id,
          profileId,
          categoryId: ov.categoryId,
          month: parsed.data.month,
          amount: ov.amount,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: [
            categoryBudgetOverrides.userId,
            categoryBudgetOverrides.profileId,
            categoryBudgetOverrides.categoryId,
            categoryBudgetOverrides.month,
          ],
          set: {
            amount: ov.amount,
            updatedAt: nowIso,
          },
        });
    }

    return NextResponse.json({
      copiedCount: prevOverrides.length,
      previousMonth: prevMonth,
    });
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/budget-overrides/copy-previous',
      'Failed to copy previous month overrides'
    );
  }
}
