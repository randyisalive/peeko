import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, settings } from '@/db/schema';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const createAccountSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['cash', 'checking', 'savings', 'investment', 'credit_card']),
  balance: z.number().int(),
  currency: z.string().max(10).optional().default(''),
  creditLimit: z.number().int().min(0).optional().default(0),
  statementClosingDay: z.number().int().min(1).max(31).nullable().optional(),
  paymentDueDay: z.number().int().min(1).max(31).nullable().optional(),
  isLiquid: z.boolean().optional(),
  institution: z.string().max(100).optional().default(''),
  profileId: z.number().int().positive().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    let rows = await db.select().from(accounts);

    if (rawProfile === 'all' || rawProfile === '0') {
      return NextResponse.json({ accounts: rows });
    }

    let filterProfileId: number | null = null;
    if (rawProfile) {
      const parsed = parseInt(rawProfile, 10);
      if (Number.isFinite(parsed) && parsed > 0) filterProfileId = parsed;
    } else {
      const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
      if (cfg && cfg.activeProfileId > 0) filterProfileId = cfg.activeProfileId;
    }

    if (filterProfileId !== null) {
      rows = rows.filter((a) => a.profileId === filterProfileId);
    }

    return NextResponse.json({ accounts: rows });
  } catch (err) {
    console.error('GET /api/accounts error:', err);
    return NextResponse.json({ error: 'Failed to load accounts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createAccountSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid account payload' }, { status: 400 });
    }
    const d = parsed.data;
    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    const effectiveProfileId =
      d.profileId ?? (cfg?.activeProfileId && cfg.activeProfileId > 0 ? cfg.activeProfileId : 1);

    const nowIso = new Date().toISOString();
    const defaultLiquid = d.type === 'cash' || d.type === 'checking' || d.type === 'savings';

    const [created] = await db
      .insert(accounts)
      .values({
        name: d.name.trim(),
        type: d.type,
        balance: d.balance,
        currency: d.currency.trim().toUpperCase(),
        creditLimit: d.type === 'credit_card' ? d.creditLimit : 0,
        statementClosingDay: d.type === 'credit_card' ? (d.statementClosingDay ?? null) : null,
        paymentDueDay: d.type === 'credit_card' ? (d.paymentDueDay ?? null) : null,
        isLiquid: d.isLiquid ?? defaultLiquid,
        institution: d.institution.trim(),
        profileId: effectiveProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ account: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/accounts error:', err);
    return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
  }
}
