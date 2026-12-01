import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull, like, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import {
  categories,
  categoryBudgetOverrides,
  transactions,
  transactionSplits,
} from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  resolveMonthlyCategoryBudgets,
  shiftYearMonth,
} from '@/lib/finance/budget-overrides';
import { calculateBudgetRollovers } from '@/lib/finance/rollover';

const createCategorySchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['expense', 'income']),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']),
  isFixed: z.boolean().optional().default(false),
  monthlyBudget: z.number().int().min(0).optional().default(0),
  rolloverEnabled: z.boolean().optional().default(false),
  color: z.string().optional().default('#0ea5e9'),
  icon: z.string().optional().default('tag'),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const month = req.nextUrl.searchParams.get('month');
    const profileParam = req.nextUrl.searchParams.get('profileId');
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, user.id));

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ categories: rows });
    }

    const defaultProfileId = await getUserActiveProfileId(user.id);
    const parsedProfile = profileParam ? parseInt(profileParam, 10) : NaN;
    const requestedProfile = Number.isFinite(parsedProfile)
      ? parsedProfile
      : defaultProfileId;
    const overrideProfileId = requestedProfile > 0 ? requestedProfile : defaultProfileId;

    const prevMonth = shiftYearMonth(month, -1);
    const txConditions: Array<SQL<unknown> | undefined> = [
      eq(transactions.userId, user.id),
      isNull(transactions.deletedAt),
      or(like(transactions.date, `${month}%`), like(transactions.date, `${prevMonth}%`)),
    ];
    if (requestedProfile > 0) {
      txConditions.push(eq(transactions.profileId, requestedProfile));
    }

    const [txRows, splitRows, overrideRows] = await Promise.all([
      db.select().from(transactions).where(and(...txConditions)),
      db.select().from(transactionSplits).where(eq(transactionSplits.userId, user.id)),
      db
        .select()
        .from(categoryBudgetOverrides)
        .where(
          and(
            eq(categoryBudgetOverrides.userId, user.id),
            eq(categoryBudgetOverrides.profileId, overrideProfileId),
            or(
              eq(categoryBudgetOverrides.month, month),
              eq(categoryBudgetOverrides.month, prevMonth)
            )
          )
        ),
    ]);

    const splitsByTx = new Map<number, typeof splitRows>();
    for (const sp of splitRows) {
      const list = splitsByTx.get(sp.transactionId) ?? [];
      list.push(sp);
      splitsByTx.set(sp.transactionId, list);
    }

    const prevSpend = new Map<number, number>();
    const currSpend = new Map<number, number>();

    for (const tx of txRows) {
      if (tx.type !== 'expense') continue;
      const targetMap = tx.date.startsWith(month) ? currSpend : prevSpend;
      const splits = splitsByTx.get(tx.id);
      if (splits && splits.length > 0 && !tx.loanId) {
        for (const sp of splits) {
          if (sp.categoryId) {
            targetMap.set(sp.categoryId, (targetMap.get(sp.categoryId) ?? 0) + sp.amount);
          }
        }
      } else if (tx.categoryId) {
        targetMap.set(tx.categoryId, (targetMap.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    const currOverrideMap = new Map<number, number>();
    const prevOverrideMap = new Map<number, number>();
    for (const ov of overrideRows) {
      if (ov.month === month) currOverrideMap.set(ov.categoryId, ov.amount);
      else if (ov.month === prevMonth) prevOverrideMap.set(ov.categoryId, ov.amount);
    }

    const resolvedCurr = resolveMonthlyCategoryBudgets(rows, currOverrideMap);
    const resolvedPrev = resolveMonthlyCategoryBudgets(rows, prevOverrideMap);
    const currBudgetsForRollover = new Map<number, number>();
    const prevBudgetsForRollover = new Map<number, number>();
    for (const cat of rows) {
      currBudgetsForRollover.set(
        cat.id,
        resolvedCurr.get(cat.id)?.effectiveBaseBudgetMinor ?? cat.monthlyBudget
      );
      prevBudgetsForRollover.set(
        cat.id,
        resolvedPrev.get(cat.id)?.effectiveBaseBudgetMinor ?? cat.monthlyBudget
      );
    }

    const rollovers = calculateBudgetRollovers(rows, prevSpend, currSpend, {
      prevMonthBudgetsByCat: prevBudgetsForRollover,
      currMonthBudgetsByCat: currBudgetsForRollover,
    });

    return NextResponse.json({
      categories: rows.map((cat) => {
        const st = rollovers.get(cat.id);
        const res = resolvedCurr.get(cat.id);
        return {
          ...cat,
          baseBudgetMinor: res?.baseBudgetMinor ?? cat.monthlyBudget,
          overrideBudgetMinor: res?.overrideBudgetMinor ?? null,
          isOverridden: res?.isOverridden ?? false,
          carryOverMinor: st?.carryOverMinor ?? 0,
          effectiveBudgetMinor: st?.effectiveBudgetMinor ?? cat.monthlyBudget,
          spentMinor: st?.currentSpentMinor ?? 0,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/categories', 'Failed to load categories');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createCategorySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category payload' }, { status: 400 });
    }
    const [created] = await db
      .insert(categories)
      .values({ ...parsed.data, userId: user.id })
      .returning();
    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/categories', 'Failed to create category');
  }
}
