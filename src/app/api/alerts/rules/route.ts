import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { alertRules } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const createRuleSchema = z.object({
  profileId: z.number().int().positive().optional(),
  ruleType: z.enum(['large_expense', 'upcoming_bill_days', 'category_threshold_pct']),
  thresholdValue: z.number().int().positive(),
});

const deleteRuleSchema = z.object({
  id: z.number().int().positive(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const profileParam = req.nextUrl.searchParams.get('profileId');
    const parsedProfile = profileParam ? parseInt(profileParam, 10) : NaN;

    const rows =
      Number.isFinite(parsedProfile) && parsedProfile > 0
        ? await db
            .select()
            .from(alertRules)
            .where(and(eq(alertRules.userId, user.id), eq(alertRules.profileId, parsedProfile)))
            .orderBy(desc(alertRules.id))
        : await db
            .select()
            .from(alertRules)
            .where(eq(alertRules.userId, user.id))
            .orderBy(desc(alertRules.id));

    return NextResponse.json({ rules: rows });
  } catch (err) {
    return handleApiError(err, 'GET /api/alerts/rules', 'Failed to load alert rules');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createRuleSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid alert rule payload' }, { status: 400 });
    }

    const profileId = parsed.data.profileId ?? (await getUserActiveProfileId(user.id));

    const [created] = await db
      .insert(alertRules)
      .values({
        userId: user.id,
        profileId,
        ruleType: parsed.data.ruleType,
        thresholdValue: parsed.data.thresholdValue,
        isActive: true,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({ rule: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/alerts/rules', 'Failed to create alert rule');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = deleteRuleSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid rule ID' }, { status: 400 });
    }

    const deleted = await db
      .delete(alertRules)
      .where(and(eq(alertRules.id, parsed.data.id), eq(alertRules.userId, user.id)))
      .returning({ id: alertRules.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Alert rule not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/alerts/rules', 'Failed to delete alert rule');
  }
}
