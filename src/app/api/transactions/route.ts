import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, like, lte, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, transactions, transactionSplits } from '@/db/schema';
import { insertTransactionWithEffects, parseTagsJson } from '@/lib/finance/ledger';

const splitItemSchema = z.object({
  categoryId: z.number().int().positive().nullable(),
  amount: z.number().int().positive(),
  note: z.string().max(200).optional().default(''),
});

const createTxSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().int().positive(),
  type: z.enum(['income', 'expense', 'transfer']),
  description: z.string().min(1).max(200),
  notes: z.string().max(1000).optional().default(''),
  tags: z.array(z.string()).optional().default([]),
  isTaxDeductible: z.boolean().optional().default(false),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  toAccountId: z.number().int().positive().nullable().optional(),
  loanId: z.number().int().positive().nullable().optional(),
  goalId: z.number().int().positive().nullable().optional(),
  splits: z.array(splitItemSchema).optional().default([]),
});

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const month = sp.get('month');
    const search = sp.get('search')?.trim();
    const type = sp.get('type');
    const categoryId = sp.get('categoryId');
    const accountId = sp.get('accountId');
    const from = sp.get('from');
    const to = sp.get('to');
    const taxOnly = sp.get('taxDeductible') === 'true';

    const conditions = [];
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      conditions.push(like(transactions.date, `${month}%`));
    }
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      conditions.push(gte(transactions.date, from));
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      conditions.push(lte(transactions.date, to));
    }
    if (type && ['income', 'expense', 'transfer'].includes(type)) {
      conditions.push(eq(transactions.type, type));
    }
    if (taxOnly) {
      conditions.push(eq(transactions.isTaxDeductible, true));
    }
    if (accountId && accountId !== 'all') {
      const aid = parseInt(accountId, 10);
      if (Number.isFinite(aid)) {
        conditions.push(or(eq(transactions.accountId, aid), eq(transactions.toAccountId, aid)));
      }
    }
    if (search) {
      conditions.push(
        or(
          like(transactions.description, `%${search}%`),
          like(transactions.notes, `%${search}%`),
          like(transactions.tags, `%${search}%`)
        )
      );
    }

    const [rows, allCats, allAccs, allSplits] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(transactions.date), desc(transactions.id)),
      db.select().from(categories),
      db.select().from(accounts),
      db.select().from(transactionSplits),
    ]);

    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const accMap = new Map(allAccs.map((a) => [a.id, a]));
    const splitsByTx = new Map<number, Array<{ id: number; categoryId: number | null; categoryName: string; amount: number; note: string }>>();

    for (const spRow of allSplits) {
      const arr = splitsByTx.get(spRow.transactionId) ?? [];
      arr.push({
        id: spRow.id,
        categoryId: spRow.categoryId,
        categoryName: spRow.categoryId ? catMap.get(spRow.categoryId)?.name ?? 'Uncategorized' : 'Uncategorized',
        amount: spRow.amount,
        note: spRow.note,
      });
      splitsByTx.set(spRow.transactionId, arr);
    }

    let filtered = rows;
    if (categoryId && categoryId !== 'all') {
      if (categoryId === 'uncategorized') {
        filtered = rows.filter((r) => r.categoryId === null && !(splitsByTx.get(r.id)?.length));
      } else {
        const cid = parseInt(categoryId, 10);
        if (Number.isFinite(cid)) {
          filtered = rows.filter(
            (r) =>
              r.categoryId === cid ||
              (splitsByTx.get(r.id)?.some((s) => s.categoryId === cid) ?? false)
          );
        }
      }
    }

    const enriched = filtered.map((r) => {
      const txSplits = splitsByTx.get(r.id) ?? [];
      return {
        ...r,
        tags: parseTagsJson(r.tags),
        splits: txSplits,
        categoryName:
          txSplits.length > 0
            ? `Split (${txSplits.length})`
            : r.categoryId
              ? catMap.get(r.categoryId)?.name ?? 'Uncategorized'
              : 'Uncategorized',
        categoryColor: r.categoryId ? catMap.get(r.categoryId)?.color ?? '#64748b' : '#64748b',
        accountName: r.accountId ? accMap.get(r.accountId)?.name ?? '—' : '—',
        toAccountName: r.toAccountId ? accMap.get(r.toAccountId)?.name ?? null : null,
      };
    });

    return NextResponse.json({ transactions: enriched });
  } catch (err) {
    console.error('GET /api/transactions error:', err);
    return NextResponse.json({ error: 'Failed to load transactions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createTxSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid transaction data', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.splits.length > 0) {
      const splitSum = d.splits.reduce((s, sp) => s + sp.amount, 0);
      if (splitSum !== d.amount) {
        return NextResponse.json(
          { error: 'Split amounts must sum exactly to the transaction total.' },
          { status: 400 }
        );
      }
    }

    const created = await insertTransactionWithEffects({
      date: d.date,
      amount: d.amount,
      type: d.type,
      description: d.description.trim(),
      notes: d.notes,
      tags: JSON.stringify(d.tags),
      isTaxDeductible: d.isTaxDeductible,
      categoryId: d.splits.length > 0 ? d.splits[0].categoryId : d.categoryId ?? null,
      accountId: d.accountId ?? null,
      toAccountId: d.type === 'transfer' ? d.toAccountId ?? null : null,
      loanId: d.loanId ?? null,
      goalId: d.goalId ?? null,
      recurringId: null,
      createdAt: new Date().toISOString(),
    });

    if (d.splits.length > 0) {
      await db.insert(transactionSplits).values(
        d.splits.map((sp) => ({
          transactionId: created.id,
          categoryId: sp.categoryId,
          amount: sp.amount,
          note: sp.note,
        }))
      );
    }

    return NextResponse.json({ transaction: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/transactions error:', err);
    return NextResponse.json({ error: 'Failed to create transaction' }, { status: 500 });
  }
}
