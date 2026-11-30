import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDbReady } from '@/db';
import { insertTransactionWithEffects } from '@/lib/finance/ledger';

const importSchema = z.object({
  rows: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amount: z.number().int().positive(),
        type: z.enum(['income', 'expense', 'transfer']),
        description: z.string().min(1).max(200),
        notes: z.string().optional().default(''),
        categoryId: z.number().int().positive().nullable().optional(),
        accountId: z.number().int().positive().nullable().optional(),
      })
    )
    .min(1)
    .max(500),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = importSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid CSV import payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    let importedCount = 0;

    for (const row of parsed.data.rows) {
      await insertTransactionWithEffects({
        date: row.date,
        amount: row.amount,
        type: row.type,
        description: row.description.trim(),
        notes: row.notes,
        tags: JSON.stringify(['csv-import']),
        categoryId: row.categoryId ?? null,
        accountId: row.accountId ?? null,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      });
      importedCount++;
    }

    return NextResponse.json({ importedCount }, { status: 201 });
  } catch (err) {
    console.error('POST /api/transactions/import error:', err);
    return NextResponse.json({ error: 'Failed to import CSV rows' }, { status: 500 });
  }
}
