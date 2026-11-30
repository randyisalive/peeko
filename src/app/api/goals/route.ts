import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { savingsGoals, settings } from '@/db/schema';
import { calculateGoalProgress } from '@/lib/finance/metrics';

const createGoalSchema = z.object({
  name: z.string().min(1).max(120),
  targetAmount: z.number().int().positive(),
  currentAmount: z.number().int().min(0).optional().default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  monthlyContribution: z.number().int().min(0).optional().default(0),
  category: z
    .enum(['emergency', 'sinking_fund', 'investment', 'purchase', 'other'])
    .default('sinking_fund'),
  priority: z.number().int().min(1).max(10).optional().default(1),
  profileId: z.number().int().positive().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    let rows = await db.select().from(savingsGoals).orderBy(asc(savingsGoals.priority));

    if (rawProfile !== 'all' && rawProfile !== '0') {
      let filterProfileId: number | null = null;
      if (rawProfile) {
        const parsed = parseInt(rawProfile, 10);
        if (Number.isFinite(parsed) && parsed > 0) filterProfileId = parsed;
      } else {
        const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
        if (cfg && cfg.activeProfileId > 0) filterProfileId = cfg.activeProfileId;
      }
      if (filterProfileId !== null) {
        rows = rows.filter((g) => g.profileId === filterProfileId);
      }
    }

    const enriched = rows.map((g) => ({
      ...g,
      ...calculateGoalProgress(g),
    }));
    return NextResponse.json({ goals: enriched });
  } catch (err) {
    console.error('GET /api/goals error:', err);
    return NextResponse.json({ error: 'Failed to load goals' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createGoalSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid savings goal payload' }, { status: 400 });
    }
    const d = parsed.data;
    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    const effectiveProfileId =
      d.profileId ?? (cfg?.activeProfileId && cfg.activeProfileId > 0 ? cfg.activeProfileId : 1);

    const nowIso = new Date().toISOString();
    const [created] = await db
      .insert(savingsGoals)
      .values({
        name: d.name.trim(),
        targetAmount: d.targetAmount,
        currentAmount: d.currentAmount,
        targetDate: d.targetDate ?? null,
        monthlyContribution: d.monthlyContribution,
        category: d.category,
        priority: d.priority,
        profileId: effectiveProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    return NextResponse.json({ goal: { ...created, ...calculateGoalProgress(created) } }, { status: 201 });
  } catch (err) {
    console.error('POST /api/goals error:', err);
    return NextResponse.json({ error: 'Failed to create savings goal' }, { status: 500 });
  }
}
