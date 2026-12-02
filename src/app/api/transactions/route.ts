import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, ilike, isNull, like, lte, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import {
  accounts,
  attachments,
  categories,
  categorizationRules,
  transactions,
  transactionSplits,
} from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { insertTransactionWithEffects, parseTagsJson } from '@/lib/finance/ledger';
import { matchCategorizationRule } from '@/lib/finance/rules';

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
  profileId: z.number().int().positive().optional(),
  splits: z.array(splitItemSchema).optional().default([]),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const month = sp.get('month');
    const search = sp.get('search')?.trim();
    const type = sp.get('type');
    const categoryId = sp.get('categoryId');
    const accountId = sp.get('accountId');
    const profileId = sp.get('profileId');
    const from = sp.get('from');
    const to = sp.get('to');
    const taxOnly = sp.get('taxDeductible') === 'true';
    const receiptFilter = sp.get('receiptFilter');

    const conditions: Array<SQL<unknown> | undefined> = [
      eq(transactions.userId, user.id),
      isNull(transactions.deletedAt),
    ];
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
    if (profileId && profileId !== 'all') {
      const pid = parseInt(profileId, 10);
      if (Number.isFinite(pid)) {
        conditions.push(eq(transactions.profileId, pid));
      }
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
          ilike(transactions.description, `%${search}%`),
          ilike(transactions.notes, `%${search}%`),
          ilike(transactions.tags, `%${search}%`)
        )
      );
    }

    const [rows, allCats, allAccs, allSplits, allAttachments] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(and(...conditions))
        .orderBy(desc(transactions.date), desc(transactions.id)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
      db.select().from(transactionSplits).where(eq(transactionSplits.userId, user.id)),
      db
        .select({
          id: attachments.id,
          transactionId: attachments.transactionId,
        })
        .from(attachments)
        .where(eq(attachments.userId, user.id)),
    ]);

    const attachmentCountByTx = new Map<number, number>();
    for (const att of allAttachments) {
      if (att.transactionId) {
        attachmentCountByTx.set(
          att.transactionId,
          (attachmentCountByTx.get(att.transactionId) ?? 0) + 1
        );
      }
    }

    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const accMap = new Map(allAccs.map((a) => [a.id, a]));
    const splitsByTx = new Map<
      number,
      Array<{ id: number; categoryId: number | null; categoryName: string; amount: number; note: string }>
    >();

    for (const spRow of allSplits) {
      const arr = splitsByTx.get(spRow.transactionId) ?? [];
      arr.push({
        id: spRow.id,
        categoryId: spRow.categoryId,
        categoryName: spRow.categoryId
          ? catMap.get(spRow.categoryId)?.name ?? 'Uncategorized'
          : 'Uncategorized',
        amount: spRow.amount,
        note: spRow.note,
      });
      splitsByTx.set(spRow.transactionId, arr);
    }

    let filtered = rows;
    if (categoryId && categoryId !== 'all') {
      if (categoryId === 'uncategorized') {
        filtered = rows.filter((r) => r.categoryId === null && !splitsByTx.get(r.id)?.length);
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

    if (receiptFilter === 'has_receipt') {
      filtered = filtered.filter((r) => (attachmentCountByTx.get(r.id) ?? 0) > 0);
    } else if (receiptFilter === 'missing_tax_receipt') {
      filtered = filtered.filter(
        (r) => r.isTaxDeductible && (attachmentCountByTx.get(r.id) ?? 0) === 0
      );
    }

    const enriched = filtered.map((r) => {
      const txSplits = splitsByTx.get(r.id) ?? [];
      return {
        ...r,
        tags: parseTagsJson(r.tags),
        splits: txSplits,
        attachmentCount: attachmentCountByTx.get(r.id) ?? 0,
        categoryName:
          txSplits.length > 0
            ? `Split (${txSplits.length})`
            : r.categoryId
              ? catMap.get(r.categoryId)?.name ?? 'Uncategorized'
              : 'Uncategorized',
        categoryColor: r.categoryId ? catMap.get(r.categoryId)?.color ?? '#64748b' : '#64748b',
        accountName: r.accountId ? accMap.get(r.accountId)?.name ?? '—' : '—',
        accountCurrency: r.accountId ? accMap.get(r.accountId)?.currency || '' : '',
        toAccountName: r.toAccountId ? accMap.get(r.toAccountId)?.name ?? null : null,
        toAccountCurrency: r.toAccountId ? accMap.get(r.toAccountId)?.currency || '' : '',
      };
    });

    return NextResponse.json({ transactions: enriched });
  } catch (err) {
    return handleApiError(err, 'GET /api/transactions', 'Failed to load transactions');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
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

    let resolvedCategoryId = d.splits.length > 0 ? d.splits[0].categoryId : d.categoryId ?? null;
    let resolvedAccountId = d.accountId ?? null;
    const mergedTags = [...d.tags];

    if (resolvedCategoryId === null && d.splits.length === 0 && d.type !== 'transfer') {
      const activeRules = await db
        .select()
        .from(categorizationRules)
        .where(and(eq(categorizationRules.userId, user.id), eq(categorizationRules.isActive, true)));
      const matched = matchCategorizationRule(
        { description: d.description, type: d.type },
        activeRules
      );
      if (matched) {
        resolvedCategoryId = matched.categoryId;
        if (resolvedAccountId === null && matched.accountId !== null) {
          resolvedAccountId = matched.accountId;
        }
        for (const rt of matched.tags) {
          if (!mergedTags.includes(rt)) mergedTags.push(rt);
        }
      }
    }

    const toAccountId = d.type === 'transfer' ? d.toAccountId ?? null : null;
    const resolvedLoanId = d.type === 'income' ? null : (d.loanId ?? null);
    if (
      d.type === 'transfer' &&
      resolvedAccountId &&
      toAccountId &&
      resolvedAccountId === toAccountId
    ) {
      return NextResponse.json(
        { error: 'Source and destination accounts must be different.' },
        { status: 400 }
      );
    }
    const refError = await validateOwnedReferences(user.id, {
      accountId: resolvedAccountId,
      toAccountId,
      categoryId: resolvedCategoryId,
      loanId: resolvedLoanId,
      goalId: d.goalId ?? null,
    });
    if (refError) {
      return NextResponse.json({ error: refError }, { status: 404 });
    }
    for (const sp of d.splits) {
      if (sp.categoryId !== null) {
        const spErr = await validateOwnedReferences(user.id, { categoryId: sp.categoryId });
        if (spErr) return NextResponse.json({ error: spErr }, { status: 404 });
      }
    }

    const effectiveProfileId = d.profileId ?? (await getUserActiveProfileId(user.id));

    const created = await insertTransactionWithEffects({
      userId: user.id,
      date: d.date,
      amount: d.amount,
      type: d.type,
      description: d.description.trim(),
      notes: d.notes,
      tags: JSON.stringify(mergedTags),
      isTaxDeductible: d.isTaxDeductible,
      categoryId: resolvedCategoryId,
      accountId: resolvedAccountId,
      toAccountId,
      loanId: resolvedLoanId,
      goalId: d.goalId ?? null,
      recurringId: null,
      profileId: effectiveProfileId,
      createdAt: new Date().toISOString(),
    });

    if (d.splits.length > 0) {
      await db.insert(transactionSplits).values(
        d.splits.map((sp) => ({
          userId: user.id,
          transactionId: created.id,
          categoryId: sp.categoryId,
          amount: sp.amount,
          note: sp.note,
        }))
      );
    }

    return NextResponse.json({ transaction: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/transactions', 'Failed to create transaction');
  }
}
