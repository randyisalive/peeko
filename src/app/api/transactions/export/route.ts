import { NextRequest, NextResponse } from 'next/server';
import { desc, like } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, transactions } from '@/db/schema';
import { fromMinor } from '@/lib/finance/currency';
import { generateTransactionsCsv } from '@/lib/finance/csv';
import { parseTagsJson } from '@/lib/finance/ledger';

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const month = req.nextUrl.searchParams.get('month');

    const [rows, allCats, allAccs] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(month && /^\d{4}-\d{2}$/.test(month) ? like(transactions.date, `${month}%`) : undefined)
        .orderBy(desc(transactions.date), desc(transactions.id)),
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

    const filename = month ? `transactions-${month}.csv` : 'transactions-all.csv';
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error('GET /api/transactions/export error:', err);
    return NextResponse.json({ error: 'Failed to export CSV' }, { status: 500 });
  }
}
