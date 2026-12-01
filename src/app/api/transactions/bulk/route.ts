import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { transactions } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { parseTagsJson } from '@/lib/finance/ledger';
import { softDeleteTransactionsByIds } from '@/lib/finance/trash';

const bulkSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
  action: z.enum(['categorize', 'tag', 'tax_deductible', 'delete']),
  categoryId: z.number().int().positive().nullable().optional(),
  tag: z.string().max(40).optional(),
  isTaxDeductible: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = bulkSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid bulk action payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.action === 'categorize' && d.categoryId) {
      const refErr = await validateOwnedReferences(user.id, { categoryId: d.categoryId });
      if (refErr) {
        return NextResponse.json({ error: refErr }, { status: 404 });
      }
    }

    const rows = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          inArray(transactions.id, d.ids),
          isNull(transactions.deletedAt)
        )
      );

    if (rows.length === 0) {
      return NextResponse.json({ ok: true, affectedCount: 0 });
    }

    if (d.action === 'categorize') {
      await db
        .update(transactions)
        .set({ categoryId: d.categoryId ?? null })
        .where(
          and(
            eq(transactions.userId, user.id),
            inArray(transactions.id, d.ids),
            isNull(transactions.deletedAt)
          )
        );
    } else if (d.action === 'tax_deductible') {
      await db
        .update(transactions)
        .set({ isTaxDeductible: Boolean(d.isTaxDeductible ?? true) })
        .where(
          and(
            eq(transactions.userId, user.id),
            inArray(transactions.id, d.ids),
            isNull(transactions.deletedAt)
          )
        );
    } else if (d.action === 'tag') {
      const cleanTag = (d.tag ?? '').trim();
      if (!cleanTag) {
        return NextResponse.json({ error: 'Tag cannot be empty' }, { status: 400 });
      }
      for (const row of rows) {
        const existingTags = parseTagsJson(row.tags);
        if (!existingTags.some((t) => t.toLowerCase() === cleanTag.toLowerCase())) {
          existingTags.push(cleanTag);
          await db
            .update(transactions)
            .set({ tags: JSON.stringify(existingTags) })
            .where(and(eq(transactions.id, row.id), eq(transactions.userId, user.id)));
        }
      }
    } else if (d.action === 'delete') {
      const result = await softDeleteTransactionsByIds(user.id, d.ids);
      return NextResponse.json({
        ok: true,
        affectedCount: result.softDeletedIds.length,
        softDeletedIds: result.softDeletedIds,
        impactedStatementReviews: result.impactedStatementReviews,
      });
    }

    return NextResponse.json({ ok: true, affectedCount: rows.length });
  } catch (err) {
    return handleApiError(err, 'POST /api/transactions/bulk', 'Failed to run bulk action');
  }
}
