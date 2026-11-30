import { NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { fxRates } from '@/db/schema';
import { CURRENCIES } from '@/lib/finance/currency';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

export async function POST() {
  try {
    await ensureDbReady();
    const res = await fetch('https://api.frankfurter.app/latest?from=USD', {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `FX provider returned HTTP ${res.status}. Existing rates kept.` },
        { status: 502 }
      );
    }

    const payload = (await res.json()) as {
      base?: string;
      rates?: Record<string, number>;
    };

    const rawRates = payload.rates ?? {};
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    // Frankfurter returns units of X per 1 USD; app stores rateToBase = USD value per 1 unit of X.
    for (const code of Object.keys(CURRENCIES)) {
      let rateToBase: number | null = null;
      if (code === 'USD') {
        rateToBase = 1;
      } else if (typeof rawRates[code] === 'number' && rawRates[code] > 0) {
        rateToBase = Number((1 / rawRates[code]).toFixed(8));
      }

      if (rateToBase !== null) {
        await db
          .insert(fxRates)
          .values({ currency: code, rateToBase, updatedAt: nowIso })
          .onConflictDoUpdate({
            target: fxRates.currency,
            set: { rateToBase, updatedAt: nowIso },
          });
        updatedCount++;
      }
    }

    await syncCurrentNetWorthSnapshot();
    const rates = await db.select().from(fxRates).orderBy(asc(fxRates.currency));
    return NextResponse.json({ ok: true, updatedCount, updatedAt: nowIso, rates });
  } catch (err) {
    console.error('POST /api/fx-rates/sync error:', err);
    return NextResponse.json(
      { error: 'Could not reach live FX service (offline?). Existing rates were kept.' },
      { status: 502 }
    );
  }
}
