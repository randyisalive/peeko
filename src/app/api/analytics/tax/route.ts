import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, like } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, transactions } from '@/db/schema';
import { fromMinor } from '@/lib/finance/currency';
import { generateTransactionsCsv } from '@/lib/finance/csv';
import { parseTagsJson } from '@/lib/finance/ledger';

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const year = req.nextUrl.searchParams.get('year') || String(new Date().getFullYear());
    const [rows, allCats, allAccs] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.isTaxDeductible, true), like(transactions.date, `${year}%`)))
        .orderBy(desc(transactions.date)),
      db.select().from(categories),
      db.select().from(accounts),
    ]);

    const catMap = new Map(allCats.map((c) => [c.id, c.name]));
    const accMap = new Map(allAccs.map((a) => [a.id, a.name]));

    const csv = generateTransactionsCsv(
      rows.map((r) => ({
        date: r.date,
        description: r.description,
        type: r.type,
        amountMajor: fromMinor(r.amount).toFixed(2),
        category: r.categoryId ? catMap.get(r.categoryId) ?? 'Uncategorized' : 'Uncategorized',
        account: r.accountId ? accMap.get(r.accountId) ?? '' : '',
        tags: parseTagsJson(r.tags).join(', '),
        notes: r.notes,
      }))
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="tax-deductible-${year}.csv"`,
      },
    });
  } catch (err) {
    console.error('GET /api/analytics/tax error:', err);
    return NextResponse.json({ error: 'Failed to export tax CSV' }, { status: 500 });
  }
}
