import { NextRequest, NextResponse } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { transactions } from '@/db/schema';
import {
  applyTransactionEffects,
  parseTagsJson,
  syncCurrentNetWorthSnapshot,
} from '@/lib/finance/ledger';

const bulkSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
  action: z.enum(['categorize', 'tag', 'tax_deductible', 'delete']),
  categoryId: z.number().int().positive().nullable().optional(),
  tag: z.string().max(40).optional(),
  isTaxDeductible: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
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
    const rows = await db
      .select()
      .from(transactions)
      .where(inArray(transactions.id, d.ids));

    if (rows.length === 0) {
      return NextResponse.json({ ok: true, affectedCount: 0 });
    }

    if (d.action === 'categorize') {
      await db
        .update(transactions)
        .set({ categoryId: d.categoryId ?? null })
        .where(inArray(transactions.id, d.ids));
    } else if (d.action === 'tax_deductible') {
      await db
        .update(transactions)
        .set({ isTaxDeductible: Boolean(d.isTaxDeductible ?? true) })
        .where(inArray(transactions.id, d.ids));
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
            .where(eq(transactions.id, row.id));
        }
      }
    } else if (d.action === 'delete') {
      for (const row of rows) {
        await applyTransactionEffects(row, -1);
      }
      await db.delete(transactions).where(inArray(transactions.id, d.ids));
      await syncCurrentNetWorthSnapshot();
    }

    return NextResponse.json({ ok: true, affectedCount: rows.length });
  } catch (err) {
    console.error('POST /api/transactions/bulk error:', err);
    return NextResponse.json({ error: 'Failed to run bulk action' }, { status: 500 });
  }
}
