import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { fxRates } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const putRatesSchema = z.object({
  rates: z
    .array(
      z.object({
        currency: z.string().min(3).max(5),
        rateToBase: z.number().positive(),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(fxRates)
      .where(eq(fxRates.userId, user.id))
      .orderBy(asc(fxRates.currency));
    return NextResponse.json({ rates: rows });
  } catch (err) {
    return handleApiError(err, 'GET /api/fx-rates', 'Failed to load FX rates');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = putRatesSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid FX rates payload' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    for (const r of parsed.data.rates) {
      const code = r.currency.trim().toUpperCase();
      await db
        .insert(fxRates)
        .values({
          userId: user.id,
          currency: code,
          rateToBase: r.rateToBase,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: [fxRates.userId, fxRates.currency],
          set: { rateToBase: r.rateToBase, updatedAt: nowIso },
        });
    }

    await syncCurrentNetWorthSnapshot(user.id);
    const rows = await db
      .select()
      .from(fxRates)
      .where(eq(fxRates.userId, user.id))
      .orderBy(asc(fxRates.currency));
    return NextResponse.json({ rates: rows });
  } catch (err) {
    return handleApiError(err, 'PUT /api/fx-rates', 'Failed to update FX rates');
  }
}
