import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { holdings, settings } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { convertToBaseMinor, toMinor } from '@/lib/finance/currency';
import { getFxRatesMap } from '@/lib/finance/ledger';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const [[cfg], allHoldings, fxMap] = await Promise.all([
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(holdings).where(eq(holdings.userId, user.id)),
      getFxRatesMap(user.id),
    ]);

    const baseCurrency = cfg?.currency ?? 'USD';
    const updated: Array<{ id: number; symbol: string; marketValue: number }> = [];
    const skipped: Array<{ id: number; symbol: string; reason: string }> = [];
    const nowIso = new Date().toISOString();

    for (const h of allHoldings) {
      if (h.assetClass === 'cash' || !h.symbol.trim()) {
        skipped.push({ id: h.id, symbol: h.symbol, reason: 'Cash or blank symbol' });
        continue;
      }

      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
            h.symbol.trim()
          )}?range=1d&interval=1d`,
          {
            signal: AbortSignal.timeout(6000),
            headers: { 'User-Agent': 'FinSight/1.4' },
            cache: 'no-store',
          }
        );

        if (!res.ok) {
          skipped.push({ id: h.id, symbol: h.symbol, reason: `HTTP ${res.status}` });
          continue;
        }

        const data = (await res.json()) as {
          chart?: {
            result?: Array<{
              meta?: { regularMarketPrice?: number; currency?: string };
            }>;
          };
        };

        const meta = data.chart?.result?.[0]?.meta;
        const quotePrice = meta?.regularMarketPrice;
        const quoteCurrency = (meta?.currency || 'USD').toUpperCase();

        if (typeof quotePrice !== 'number' || !Number.isFinite(quotePrice) || quotePrice <= 0) {
          skipped.push({ id: h.id, symbol: h.symbol, reason: 'Price unavailable' });
          continue;
        }

        const targetCurrency = (h.currency || baseCurrency).toUpperCase();
        const quoteTotalMinor = toMinor(quotePrice * h.quantity);

        let nextMarketValue = quoteTotalMinor;
        if (quoteCurrency !== targetCurrency) {
          const usdMinor = convertToBaseMinor(quoteTotalMinor, quoteCurrency, 'USD', fxMap);
          const targetRate = fxMap.get(targetCurrency) ?? 1;
          nextMarketValue = targetRate > 0 ? Math.round(usdMinor / targetRate) : quoteTotalMinor;
        }

        await db
          .update(holdings)
          .set({ marketValue: nextMarketValue, updatedAt: nowIso })
          .where(and(eq(holdings.id, h.id), eq(holdings.userId, user.id)));

        updated.push({ id: h.id, symbol: h.symbol, marketValue: nextMarketValue });
      } catch (err) {
        skipped.push({
          id: h.id,
          symbol: h.symbol,
          reason: err instanceof Error ? err.message : 'Network error',
        });
      }
    }

    return NextResponse.json({ ok: true, updated, skipped });
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/holdings/sync-prices',
      'Failed to refresh live investment prices'
    );
  }
}
