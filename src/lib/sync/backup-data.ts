import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import {
  accounts,
  aiReports,
  categories,
  csvPresets,
  fxRates,
  holdings,
  loans,
  netWorthSnapshots,
  recurringTransactions,
  savingsGoals,
  settings,
  statementReviews,
  transactions,
  transactionSplits,
} from '@/db/schema';
import {
  statementDateSchema, statementMoneySchema, statementMonthSchema, storedStatementEntrySchema,
} from '@/lib/finance/statement-review';

const statementReviewBackupSchema = z.object({
  accountId: z.number().int().positive(),
  month: statementMonthSchema,
  currency: z.string().min(1).max(10),
  startDate: statementDateSchema,
  endDate: statementDateSchema,
  openingBalance: statementMoneySchema,
  closingBalance: statementMoneySchema,
  statementRows: z.array(storedStatementEntrySchema).max(5_000),
  completedAt: z.iso.datetime().nullable(),
});

export const backupSnapshotSchema = z.object({
  schemaVersion: z.number().int().min(1).max(3),
  exportedAt: z.string().optional(),
  data: z.object({
    settings: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    accounts: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    categories: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    loans: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    savingsGoals: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    recurringTransactions: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    transactions: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    transactionSplits: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    csvPresets: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    fxRates: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    holdings: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    netWorthSnapshots: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    statementReviews: z.array(statementReviewBackupSchema).optional().default([]),
    aiReports: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  }),
}).superRefine(({ data }, context) => {
  const accountIds = new Set(data.accounts.map((account) => account.id));
  const reviewKeys = new Set<string>();
  for (const [index, review] of data.statementReviews.entries()) {
    const key = `${review.accountId}:${review.month}`;
    if (!accountIds.has(review.accountId) || reviewKeys.has(key)) {
      context.addIssue({
        code: 'custom',
        path: ['data', 'statementReviews', index],
        message: 'Statement reviews must refer to an existing account and have a unique account and month.',
      });
    }
    reviewKeys.add(key);
  }
});

export type BackupSnapshot = z.infer<typeof backupSnapshotSchema>;

export async function buildBackupSnapshotObject() {
  await ensureDbReady();
  const [
    settingsRows,
    accountRows,
    categoryRows,
    loanRows,
    goalRows,
    recurringRows,
    transactionRows,
    splitRows,
    presetRows,
    fxRows,
    holdingRows,
    snapshotRows,
    reportRows,
    reviewRows,
  ] = await Promise.all([
    db.select().from(settings),
    db.select().from(accounts),
    db.select().from(categories),
    db.select().from(loans),
    db.select().from(savingsGoals),
    db.select().from(recurringTransactions),
    db.select().from(transactions),
    db.select().from(transactionSplits),
    db.select().from(csvPresets),
    db.select().from(fxRates),
    db.select().from(holdings),
    db.select().from(netWorthSnapshots),
    db.select().from(aiReports),
    db.select().from(statementReviews),
  ]);

  return {
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    data: {
      settings: settingsRows.map((s) => ({
        ...s,
        nineRouterApiKey: '',
        lockHash: '',
        lockSecret: '',
      })),
      accounts: accountRows,
      categories: categoryRows,
      loans: loanRows,
      savingsGoals: goalRows,
      recurringTransactions: recurringRows,
      transactions: transactionRows,
      transactionSplits: splitRows,
      csvPresets: presetRows,
      fxRates: fxRows,
      holdings: holdingRows,
      netWorthSnapshots: snapshotRows,
      aiReports: reportRows,
      statementReviews: reviewRows,
    },
  };
}

export async function restoreBackupSnapshotObject(snapshot: BackupSnapshot) {
  await ensureDbReady();
  const d = snapshot.data;
  const [existingCfg] = await db.select().from(settings).where(eq(settings.id, 1));

  await db.delete(statementReviews);
  await db.delete(transactionSplits);
  await db.delete(transactions);
  await db.delete(holdings);
  await db.delete(recurringTransactions);
  await db.delete(loans);
  await db.delete(savingsGoals);
  await db.delete(accounts);
  await db.delete(categories);
  await db.delete(csvPresets);
  await db.delete(netWorthSnapshots);
  await db.delete(aiReports);

  if (d.settings.length > 0) {
    const s = d.settings[0] as typeof settings.$inferInsert;
    await db
      .update(settings)
      .set({
        currency: s.currency || 'USD',
        theme: s.theme || 'system',
        emergencyFundTargetMonths: s.emergencyFundTargetMonths ?? 6,
        needsTargetPct: s.needsTargetPct ?? 50,
        wantsTargetPct: s.wantsTargetPct ?? 30,
        savingsTargetPct: s.savingsTargetPct ?? 20,
        nineRouterBaseUrl:
          s.nineRouterBaseUrl || existingCfg?.nineRouterBaseUrl || 'http://localhost:20128/v1',
        nineRouterApiKey: existingCfg?.nineRouterApiKey || '',
        nineRouterModel: s.nineRouterModel ?? existingCfg?.nineRouterModel ?? '',
        nineRouterFastModel: s.nineRouterFastModel ?? existingCfg?.nineRouterFastModel ?? '',
        nineRouterReasoningModel:
          s.nineRouterReasoningModel ?? existingCfg?.nineRouterReasoningModel ?? '',
        nineRouterVisionModel: s.nineRouterVisionModel ?? existingCfg?.nineRouterVisionModel ?? '',
        updatedAt: new Date().toISOString(),
      })
      .where(eq(settings.id, 1));
  }

  if (d.fxRates.length > 0) {
    await db.delete(fxRates);
    await db.insert(fxRates).values(d.fxRates as Array<typeof fxRates.$inferInsert>);
  }
  if (d.accounts.length > 0) {
    await db.insert(accounts).values(d.accounts as Array<typeof accounts.$inferInsert>);
  }
  if (d.categories.length > 0) {
    await db.insert(categories).values(d.categories as Array<typeof categories.$inferInsert>);
  }
  if (d.loans.length > 0) {
    await db.insert(loans).values(d.loans as Array<typeof loans.$inferInsert>);
  }
  if (d.savingsGoals.length > 0) {
    await db.insert(savingsGoals).values(d.savingsGoals as Array<typeof savingsGoals.$inferInsert>);
  }
  if (d.recurringTransactions.length > 0) {
    await db
      .insert(recurringTransactions)
      .values(d.recurringTransactions as Array<typeof recurringTransactions.$inferInsert>);
  }
  if (d.transactions.length > 0) {
    await db.insert(transactions).values(d.transactions as Array<typeof transactions.$inferInsert>);
  }
  if (d.transactionSplits.length > 0) {
    await db
      .insert(transactionSplits)
      .values(d.transactionSplits as Array<typeof transactionSplits.$inferInsert>);
  }
  for (const review of d.statementReviews) {
    await db.insert(statementReviews).values(review);
  }
  if (d.csvPresets.length > 0) {
    await db.insert(csvPresets).values(d.csvPresets as Array<typeof csvPresets.$inferInsert>);
  }
  if (d.holdings.length > 0) {
    await db.insert(holdings).values(d.holdings as Array<typeof holdings.$inferInsert>);
  }
  if (d.netWorthSnapshots.length > 0) {
    await db
      .insert(netWorthSnapshots)
      .values(d.netWorthSnapshots as Array<typeof netWorthSnapshots.$inferInsert>);
  }
  if (d.aiReports.length > 0) {
    await db.insert(aiReports).values(d.aiReports as Array<typeof aiReports.$inferInsert>);
  }

  return {
    accounts: d.accounts.length,
    categories: d.categories.length,
    transactions: d.transactions.length,
    loans: d.loans.length,
    holdings: d.holdings.length,
  };
}
