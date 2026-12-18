import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { monthlyPlans } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  getCurrentYearMonth,
  getMonthlyDashboardData,
} from '@/lib/finance/dashboard-service';

const upsertPlanSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  expectedIncomeOverride: z.number().int().min(0).nullable().optional(),
  bufferMinor: z.number().int().min(0).optional(),
  extraSavingsMinor: z.number().int().min(0).optional(),
  extraDebtMinor: z.number().int().min(0).optional(),
  plannedLoanInstallmentMinor: z.number().int().min(0).optional(),
  plannedLoanName: z.string().max(120).optional(),
  notes: z.string().max(1000).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const monthParam = req.nextUrl.searchParams.get('month') ?? undefined;
    const dash = await getMonthlyDashboardData(user.id, monthParam);
    return NextResponse.json({
      month: dash.month,
      currency: dash.currency,
      cashGap: dash.monthlyPlan.cashGap,
      incomePlan: dash.incomePlan,
      monthlyPlan: dash.monthlyPlan,
      safeToSpend: dash.safeToSpend,
      categoryBreakdown: dash.categoryBreakdown,
      loans: dash.loans,
      goals: dash.goals,
      cashFlow: dash.cashFlow,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/plan', 'Failed to load monthly plan');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = upsertPlanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid monthly plan payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const month = d.month || getCurrentYearMonth();
    const profileId = await getUserActiveProfileId(user.id);
    const nowIso = new Date().toISOString();

    const [existing] = await db
      .select()
      .from(monthlyPlans)
      .where(
        and(
          eq(monthlyPlans.userId, user.id),
          eq(monthlyPlans.profileId, profileId),
          eq(monthlyPlans.month, month)
        )
      );

    if (existing) {
      const [updated] = await db
        .update(monthlyPlans)
        .set({
          expectedIncomeOverride:
            d.expectedIncomeOverride !== undefined
              ? d.expectedIncomeOverride
              : existing.expectedIncomeOverride,
          bufferMinor: d.bufferMinor !== undefined ? d.bufferMinor : existing.bufferMinor,
          extraSavingsMinor:
            d.extraSavingsMinor !== undefined ? d.extraSavingsMinor : existing.extraSavingsMinor,
          extraDebtMinor:
            d.extraDebtMinor !== undefined ? d.extraDebtMinor : existing.extraDebtMinor,
          plannedLoanInstallmentMinor:
            d.plannedLoanInstallmentMinor !== undefined
              ? d.plannedLoanInstallmentMinor
              : existing.plannedLoanInstallmentMinor,
          plannedLoanName:
            d.plannedLoanName !== undefined ? d.plannedLoanName : existing.plannedLoanName,
          notes: d.notes !== undefined ? d.notes : existing.notes,
          updatedAt: nowIso,
        })
        .where(eq(monthlyPlans.id, existing.id))
        .returning();

      const dash = await getMonthlyDashboardData(user.id, month);
      return NextResponse.json({
        plan: updated,
        monthlyPlan: dash.monthlyPlan,
        incomePlan: dash.incomePlan,
        safeToSpend: dash.safeToSpend,
      });
    }

    const [created] = await db
      .insert(monthlyPlans)
      .values({
        userId: user.id,
        profileId,
        month,
        expectedIncomeOverride: d.expectedIncomeOverride ?? null,
        bufferMinor: d.bufferMinor ?? 0,
        extraSavingsMinor: d.extraSavingsMinor ?? 0,
        extraDebtMinor: d.extraDebtMinor ?? 0,
        plannedLoanInstallmentMinor: d.plannedLoanInstallmentMinor ?? 0,
        plannedLoanName: d.plannedLoanName ?? '',
        notes: d.notes ?? '',
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    const dash = await getMonthlyDashboardData(user.id, month);
    return NextResponse.json(
      {
        plan: created,
        monthlyPlan: dash.monthlyPlan,
        incomePlan: dash.incomePlan,
        safeToSpend: dash.safeToSpend,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'PUT /api/plan', 'Failed to save monthly plan');
  }
}

export async function PATCH(req: NextRequest) {
  return PUT(req);
}
