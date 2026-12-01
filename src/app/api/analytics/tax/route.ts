import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, isNull, like, type SQL } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, attachments, categories, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { fromMinor } from '@/lib/finance/currency';
import { generateTransactionsCsv } from '@/lib/finance/csv';
import { parseTagsJson } from '@/lib/finance/ledger';
import { readAttachmentFile } from '@/lib/sync/attachments-storage';
import { buildZipArchive, type ZipEntryInput } from '@/lib/sync/zip';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const year = sp.get('year') || String(new Date().getFullYear());
    const format = sp.get('format') || 'csv';
    const profileParam = sp.get('profileId');

    const conditions: Array<SQL<unknown> | undefined> = [
      eq(transactions.userId, user.id),
      eq(transactions.isTaxDeductible, true),
      isNull(transactions.deletedAt),
      like(transactions.date, `${year}%`),
    ];
    if (profileParam && profileParam !== '0' && profileParam !== 'all') {
      const pid = parseInt(profileParam, 10);
      if (Number.isFinite(pid)) conditions.push(eq(transactions.profileId, pid));
    }

    const [rows, allCats, allAccs] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(and(...conditions))
        .orderBy(desc(transactions.date)),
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

    if (format === 'zip') {
      const entries: ZipEntryInput[] = [{ name: `tax-deductible-${year}.csv`, data: csv }];
      const txIds = rows.map((r) => r.id);
      if (txIds.length > 0) {
        const linkedAtts = await db
          .select()
          .from(attachments)
          .where(and(eq(attachments.userId, user.id), inArray(attachments.transactionId, txIds)));

        for (const att of linkedAtts) {
          try {
            const buf = await readAttachmentFile(user.id, att.profileId, att.storedName);
            entries.push({
              name: `receipts/${att.transactionId}-${att.id}-${att.fileName}`,
              data: buf,
            });
          } catch {
            // Skip missing disk file
          }
        }
      }

      const zipBuf = buildZipArchive(entries);
      return new NextResponse(new Uint8Array(zipBuf), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="year-end-tax-${year}.zip"`,
        },
      });
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="tax-deductible-${year}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/analytics/tax', 'Failed to export tax CSV');
  }
}
