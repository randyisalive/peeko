import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { accounts, categories, recurringTransactions } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  computeNextDynamicDueDate,
  type RecurringDateRule,
} from '@/lib/finance/recurring-dates';

const createRecurringSchema = z.object({
  name: z.string().min(1).max(120),
  amount: z.number().int().positive(),
  type: z.enum(['income', 'expense']),
  frequency: z.enum(['weekly', 'biweekly', 'monthly', 'yearly']).default('monthly'),
  dayOfMonth: z.number().int().min(1).max(31).default(1),
  dateRule: z
    .enum(['fixed_day', 'working_days_before_month_end', 'last_day_of_month'])
    .optional()
    .default('fixed_day'),
  businessDayOffset: z.number().int().min(1).max(10).optional().default(2),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  autoPost: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  isPrimaryIncome: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const [activeProfileId, rows, allCats, allAccs] = await Promise.all([
      getUserActiveProfileId(user.id),
      db
        .select()
        .from(recurringTransactions)
        .where(eq(recurringTransactions.userId, user.id))
        .orderBy(asc(recurringTransactions.nextDueDate)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
    ]);
    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const accMap = new Map(allAccs.map((a) => [a.id, a]));
    const todayStr = new Date().toISOString().slice(0, 10);

    const enriched = rows
      .filter((r) => r.profileId === activeProfileId)
      .map((r) => ({
        ...r,
        isOverdue: r.isActive && r.nextDueDate < todayStr,
        categoryName: r.categoryId ? catMap.get(r.categoryId)?.name ?? 'Uncategorized' : 'Uncategorized',
        accountName: r.accountId ? accMap.get(r.accountId)?.name ?? '—' : '—',
      }));

    return NextResponse.json({ recurring: enriched });
  } catch (err) {
    return handleApiError(err, 'GET /api/recurring', 'Failed to load recurring transactions');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createRecurringSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid recurring payload' }, { status: 400 });
    }
    const d = parsed.data;
    const refErr = await validateOwnedReferences(user.id, {
      categoryId: d.categoryId ?? null,
      accountId: d.accountId ?? null,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const effectiveRule: RecurringDateRule = d.frequency === 'monthly' ? d.dateRule : 'fixed_day';
    const todayStr = new Date().toISOString().slice(0, 10);
    const resolvedNextDue =
      effectiveRule !== 'fixed_day'
        ? d.nextDueDate || computeNextDynamicDueDate(effectiveRule, todayStr, d.businessDayOffset)
        : d.nextDueDate || todayStr;
    const resolvedDay = parseInt(resolvedNextDue.slice(8, 10), 10) || d.dayOfMonth;

    const activeProfileId = await getUserActiveProfileId(user.id);
    const [created] = await db
      .insert(recurringTransactions)
      .values({
        userId: user.id,
        profileId: activeProfileId,
        name: d.name.trim(),
        amount: d.amount,
        type: d.type,
        frequency: d.frequency,
        dayOfMonth: resolvedDay,
        dateRule: effectiveRule,
        businessDayOffset: d.businessDayOffset,
        nextDueDate: resolvedNextDue,
        categoryId: d.categoryId ?? null,
        accountId: d.accountId ?? null,
        autoPost: d.autoPost,
        isActive: d.isActive,
        isPrimaryIncome: d.type === 'income' ? Boolean(d.isPrimaryIncome) : false,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({ recurring: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/recurring', 'Failed to create recurring item');
  }
}
