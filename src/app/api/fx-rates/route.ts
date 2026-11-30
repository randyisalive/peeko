import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { fxRates } from '@/db/schema';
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

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(fxRates).orderBy(asc(fxRates.currency));
    return NextResponse.json({ rates: rows });
  } catch (err) {
    console.error('GET /api/fx-rates error:', err);
    return NextResponse.json({ error: 'Failed to load FX rates' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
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
        .values({ currency: code, rateToBase: r.rateToBase, updatedAt: nowIso })
        .onConflictDoUpdate({
          target: fxRates.currency,
          set: { rateToBase: r.rateToBase, updatedAt: nowIso },
        });
    }

    await syncCurrentNetWorthSnapshot();
    const rows = await db.select().from(fxRates).orderBy(asc(fxRates.currency));
    return NextResponse.json({ rates: rows });
  } catch (err) {
    console.error('PUT /api/fx-rates error:', err);
    return NextResponse.json({ error: 'Failed to update FX rates' }, { status: 500 });
  }
}
