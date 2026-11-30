import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, settings } from '@/db/schema';
import { CURRENCIES } from '@/lib/finance/currency';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const onboardingSchema = z.object({
  currency: z.string().refine((c) => c.toUpperCase() in CURRENCIES, 'Unsupported currency'),
  accounts: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        type: z.enum(['cash', 'checking', 'savings', 'investment', 'credit_card']),
        balance: z.number().int(),
      })
    )
    .max(10)
    .optional()
    .default([]),
  template: z.enum(['solo', 'family', 'freelancer', 'skip']).optional().default('solo'),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = onboardingSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid setup payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();
    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    const activeProfileId = cfg?.activeProfileId || 1;

    let needsTargetPct = cfg?.needsTargetPct ?? 50;
    let wantsTargetPct = cfg?.wantsTargetPct ?? 30;
    let savingsTargetPct = cfg?.savingsTargetPct ?? 20;

    if (d.template === 'solo') {
      needsTargetPct = 50;
      wantsTargetPct = 30;
      savingsTargetPct = 20;
    } else if (d.template === 'family') {
      needsTargetPct = 60;
      wantsTargetPct = 20;
      savingsTargetPct = 20;
    } else if (d.template === 'freelancer') {
      needsTargetPct = 50;
      wantsTargetPct = 20;
      savingsTargetPct = 30;
    }

    await db
      .update(settings)
      .set({
        currency: d.currency.toUpperCase(),
        onboardingCompleted: true,
        needsTargetPct,
        wantsTargetPct,
        savingsTargetPct,
        updatedAt: nowIso,
      })
      .where(eq(settings.id, 1));

    for (const acc of d.accounts) {
      const defaultLiquid =
        acc.type === 'cash' || acc.type === 'checking' || acc.type === 'savings';
      await db.insert(accounts).values({
        name: acc.name.trim(),
        type: acc.type,
        balance: acc.balance,
        currency: d.currency.toUpperCase(),
        creditLimit: 0,
        isLiquid: defaultLiquid,
        institution: '',
        profileId: activeProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (d.template === 'family') {
      const existingCats = await db.select().from(categories);
      for (const cat of existingCats) {
        if (cat.bucket === 'needs' && cat.monthlyBudget > 0) {
          await db
            .update(categories)
            .set({ monthlyBudget: Math.round(cat.monthlyBudget * 1.4) })
            .where(eq(categories.id, cat.id));
        }
      }
    } else if (d.template === 'freelancer') {
      const existingCats = await db.select().from(categories);
      const hasTaxReserve = existingCats.some((c) =>
        c.name.toLowerCase().includes('tax')
      );
      if (!hasTaxReserve) {
        await db.insert(categories).values({
          name: 'Tax Reserve',
          type: 'expense',
          bucket: 'savings',
          isFixed: false,
          rolloverEnabled: true,
          monthlyBudget: 0,
          color: '#0284c7',
          icon: 'landmark',
        });
      }
    }

    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ ok: true, onboardingCompleted: true }, { status: 201 });
  } catch (err) {
    console.error('POST /api/onboarding error:', err);
    return NextResponse.json({ error: 'Failed to complete onboarding' }, { status: 500 });
  }
}
