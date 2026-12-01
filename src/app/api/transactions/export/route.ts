import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull, like } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { fromMinor } from '@/lib/finance/currency';
import { generateTransactionsCsv } from '@/lib/finance/csv';
import { parseTagsJson } from '@/lib/finance/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const month = req.nextUrl.searchParams.get('month');

    const [rows, allCats, allAccs] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(
          month && /^\d{4}-\d{2}$/.test(month)
            ? and(
                eq(transactions.userId, user.id),
                isNull(transactions.deletedAt),
                like(transactions.date, `${month}%`)
              )
            : and(eq(transactions.userId, user.id), isNull(transactions.deletedAt))
        )
        .orderBy(desc(transactions.date), desc(transactions.id)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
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
    return handleApiError(err, 'GET /api/transactions/export', 'Failed to export CSV');
  }
}
