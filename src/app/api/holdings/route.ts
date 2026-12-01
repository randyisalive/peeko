import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, holdings, settings } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { getFxRatesMap } from '@/lib/finance/ledger';
import { calculatePortfolioSummary } from '@/lib/finance/metrics';

const createHoldingSchema = z.object({
  accountId: z.number().int().positive().nullable().optional(),
  symbol: z.string().min(1).max(20),
  name: z.string().min(1).max(120),
  assetClass: z
    .enum(['etf', 'stock', 'bond', 'crypto', 'property', 'cash', 'other'])
    .default('etf'),
  quantity: z.number().positive(),
  costBasis: z.number().int().min(0),
  marketValue: z.number().int().min(0),
  targetAllocationPct: z.number().min(0).max(100).optional().default(0),
  currency: z.string().max(10).optional().default(''),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const [[cfg], rows, accRows, fxMap] = await Promise.all([
      db.select().from(settings).where(eq(settings.userId, user.id)),
      db.select().from(holdings).where(eq(holdings.userId, user.id)).orderBy(desc(holdings.marketValue)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
      getFxRatesMap(user.id),
    ]);
    const accMap = new Map(accRows.map((a) => [a.id, a.name]));
    const summary = calculatePortfolioSummary(rows, cfg?.currency ?? 'USD', fxMap);

    return NextResponse.json({
      holdings: rows.map((h) => ({
        ...h,
        accountName: h.accountId ? accMap.get(h.accountId) ?? 'Unlinked' : 'Unlinked',
      })),
      summary,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/holdings', 'Failed to load holdings');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createHoldingSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid holding payload' }, { status: 400 });
    }
    const d = parsed.data;
    const refErr = await validateOwnedReferences(user.id, { accountId: d.accountId ?? null });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const [created] = await db
      .insert(holdings)
      .values({
        userId: user.id,
        accountId: d.accountId ?? null,
        symbol: d.symbol.trim().toUpperCase(),
        name: d.name.trim(),
        assetClass: d.assetClass,
        quantity: d.quantity,
        costBasis: d.costBasis,
        marketValue: d.marketValue,
        targetAllocationPct: d.targetAllocationPct,
        currency: d.currency.trim().toUpperCase(),
        updatedAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({ holding: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/holdings', 'Failed to create holding');
  }
}
