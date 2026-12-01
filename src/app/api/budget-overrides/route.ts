import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { categoryBudgetOverrides } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';

const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

const putOverrideSchema = z.object({
  profileId: z.number().int().positive().optional(),
  categoryId: z.number().int().positive(),
  month: z.string().regex(monthRegex),
  amount: z.number().int().min(0),
});

const deleteOverrideSchema = z.object({
  profileId: z.number().int().positive().optional(),
  categoryId: z.number().int().positive(),
  month: z.string().regex(monthRegex),
});

async function resolveProfileId(userId: string, requested?: number | null): Promise<number> {
  if (requested && requested > 0) return requested;
  return getUserActiveProfileId(userId);
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const month = sp.get('month');
    const profileParam = sp.get('profileId');
    const profileId = await resolveProfileId(
      user.id,
      profileParam ? parseInt(profileParam, 10) : undefined
    );

    const conditions = [
      eq(categoryBudgetOverrides.userId, user.id),
      eq(categoryBudgetOverrides.profileId, profileId),
    ];
    if (month && monthRegex.test(month)) {
      conditions.push(eq(categoryBudgetOverrides.month, month));
    }

    const overrides = await db
      .select()
      .from(categoryBudgetOverrides)
      .where(and(...conditions));

    return NextResponse.json({ overrides, profileId });
  } catch (err) {
    return handleApiError(err, 'GET /api/budget-overrides', 'Failed to load budget overrides');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = putOverrideSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid budget override payload' }, { status: 400 });
    }

    const refError = await validateOwnedReferences(user.id, {
      categoryId: parsed.data.categoryId,
    });
    if (refError) {
      return NextResponse.json({ error: refError }, { status: 404 });
    }

    const profileId = await resolveProfileId(user.id, parsed.data.profileId);
    const nowIso = new Date().toISOString();

    const [saved] = await db
      .insert(categoryBudgetOverrides)
      .values({
        userId: user.id,
        profileId,
        categoryId: parsed.data.categoryId,
        month: parsed.data.month,
        amount: parsed.data.amount,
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
          amount: parsed.data.amount,
          updatedAt: nowIso,
        },
      })
      .returning();

    return NextResponse.json({ override: saved });
  } catch (err) {
    return handleApiError(err, 'PUT /api/budget-overrides', 'Failed to save budget override');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = deleteOverrideSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid delete override payload' }, { status: 400 });
    }

    const profileId = await resolveProfileId(user.id, parsed.data.profileId);
    await db
      .delete(categoryBudgetOverrides)
      .where(
        and(
          eq(categoryBudgetOverrides.userId, user.id),
          eq(categoryBudgetOverrides.profileId, profileId),
          eq(categoryBudgetOverrides.categoryId, parsed.data.categoryId),
          eq(categoryBudgetOverrides.month, parsed.data.month)
        )
      );

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/budget-overrides', 'Failed to reset budget override');
  }
}
