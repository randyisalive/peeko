import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { accounts, categories, categorizationRules, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { insertTransactionWithEffects } from '@/lib/finance/ledger';
import {
  detectDuplicateTransactions,
  matchCategorizationRule,
} from '@/lib/finance/rules';

const importSchema = z.object({
  skipDuplicates: z.boolean().optional().default(true),
  profileId: z.number().int().positive().optional(),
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
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = importSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid CSV import payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { rows, skipDuplicates, profileId } = parsed.data;
    const [defaultProfileId, existingRows, activeRules, ownedCats, ownedAccs] = await Promise.all([
      getUserActiveProfileId(user.id),
      db
        .select({
          date: transactions.date,
          amount: transactions.amount,
          description: transactions.description,
          type: transactions.type,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, user.id), isNull(transactions.deletedAt))),
      db
        .select()
        .from(categorizationRules)
        .where(
          and(
            eq(categorizationRules.userId, user.id),
            eq(categorizationRules.isActive, true)
          )
        ),
      db.select({ id: categories.id }).from(categories).where(eq(categories.userId, user.id)),
      db.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, user.id)),
    ]);

    const ownedCatSet = new Set(ownedCats.map((c) => c.id));
    const ownedAccSet = new Set(ownedAccs.map((a) => a.id));
    for (const row of rows) {
      if (row.categoryId != null && !ownedCatSet.has(row.categoryId)) {
        return NextResponse.json({ error: 'Category not found' }, { status: 404 });
      }
      if (row.accountId != null && !ownedAccSet.has(row.accountId)) {
        return NextResponse.json({ error: 'Account not found' }, { status: 404 });
      }
    }

    const effectiveProfileId = profileId ?? defaultProfileId;
    const duplicateIndices = detectDuplicateTransactions(rows, existingRows);

    const nowIso = new Date().toISOString();
    let importedCount = 0;
    let skippedDuplicates = 0;
    let ruleMatchedCount = 0;

    for (let i = 0; i < rows.length; i++) {
      if (skipDuplicates && duplicateIndices.has(i)) {
        skippedDuplicates++;
        continue;
      }

      const row = rows[i];
      let categoryId = row.categoryId ?? null;
      let accountId = row.accountId ?? null;
      const tags = ['csv-import'];

      if (categoryId === null && row.type !== 'transfer') {
        const matched = matchCategorizationRule(
          { description: row.description, type: row.type },
          activeRules
        );
        if (matched) {
          categoryId = matched.categoryId;
          if (accountId === null && matched.accountId !== null) {
            accountId = matched.accountId;
          }
          for (const rt of matched.tags) {
            if (!tags.includes(rt)) tags.push(rt);
          }
          ruleMatchedCount++;
        }
      }

      await insertTransactionWithEffects({
        userId: user.id,
        date: row.date,
        amount: row.amount,
        type: row.type,
        description: row.description.trim(),
        notes: row.notes,
        tags: JSON.stringify(tags),
        categoryId,
        accountId,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        profileId: effectiveProfileId,
        createdAt: nowIso,
      });
      importedCount++;
    }

    return NextResponse.json(
      { importedCount, skippedDuplicates, ruleMatchedCount },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'POST /api/transactions/import', 'Failed to import CSV rows');
  }
}
