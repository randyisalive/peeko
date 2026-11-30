import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categorizationRules, settings, transactions } from '@/db/schema';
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
    const [[cfg], existingRows, activeRules] = await Promise.all([
      db.select().from(settings).where(eq(settings.id, 1)),
      db
        .select({
          date: transactions.date,
          amount: transactions.amount,
          description: transactions.description,
          type: transactions.type,
        })
        .from(transactions),
      db
        .select()
        .from(categorizationRules)
        .where(eq(categorizationRules.isActive, true)),
    ]);

    const effectiveProfileId = profileId ?? cfg?.activeProfileId ?? 1;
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
    console.error('POST /api/transactions/import error:', err);
    return NextResponse.json({ error: 'Failed to import CSV rows' }, { status: 500 });
  }
}
