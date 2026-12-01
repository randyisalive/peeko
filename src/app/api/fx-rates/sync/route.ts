import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { fxRates } from '@/db/schema';
import { handleApiError, isUnauthorizedError, requireUser, unauthorizedResponse } from '@/lib/auth/session';
import { CURRENCIES } from '@/lib/finance/currency';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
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
          .values({
            userId: user.id,
            currency: code,
            rateToBase,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: [fxRates.userId, fxRates.currency],
            set: { rateToBase, updatedAt: nowIso },
          });
        updatedCount++;
      }
    }

    await syncCurrentNetWorthSnapshot(user.id);
    const rates = await db
      .select()
      .from(fxRates)
      .where(eq(fxRates.userId, user.id))
      .orderBy(asc(fxRates.currency));
    return NextResponse.json({ ok: true, updatedCount, updatedAt: nowIso, rates });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return unauthorizedResponse(err.message);
    }
    if (err instanceof Error && err.name === 'TimeoutError') {
      return NextResponse.json(
        { error: 'Could not reach live FX service (timeout). Existing rates were kept.' },
        { status: 502 }
      );
    }
    return handleApiError(
      err,
      'POST /api/fx-rates/sync',
      'Could not reach live FX service (offline?). Existing rates were kept.'
    );
  }
}
