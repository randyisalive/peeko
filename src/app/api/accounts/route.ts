import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts } from '@/db/schema';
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
});

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(accounts);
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
