import { lockRefundLinks, RefundLinkError, validateRefundLinks } from '@/lib/finance/refund-links';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import {
  accounts,
  aiReports,
  alertRules,
  attachments,
  categories,
  categoryBudgetOverrides,
  csvPresets,
  fxRates,
  holdings,
  loans,
  monthlyPlans,
  netWorthSnapshots,
  recurringTransactions,
  savingsGoals,
  settings,
  statementReviews,
  transactions,
  transactionSplits,
  webhookTargets,
} from '@/db/schema';
import {
  statementDateSchema,
  statementMoneySchema,
  statementMonthSchema,
  storedStatementEntrySchema,
} from '@/lib/finance/statement-review';
import { encryptSecret } from '@/lib/security/crypto';
import {
  readAttachmentFile,
  saveAttachmentFile,
} from '@/lib/sync/attachments-storage';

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
  schemaVersion: z.number().int().min(1).max(4),
  exportedAt: z.string().optional(),
  data: z.object({
    settings: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    accounts: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    categories: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    categoryBudgetOverrides: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    monthlyPlans: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    loans: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    savingsGoals: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    recurringTransactions: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    transactions: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    transactionSplits: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    attachments: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    attachmentFiles: z.record(z.string(), z.string()).optional().default({}),
    csvPresets: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    fxRates: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    holdings: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    netWorthSnapshots: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    statementReviews: z.array(statementReviewBackupSchema).optional().default([]),
    aiReports: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    alertRules: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    webhookTargets: z.array(z.record(z.string(), z.unknown())).optional().default([]),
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

function asOptionalInt(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? Math.trunc(val) : null;
}

function asInt(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.trunc(val) : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function asBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  return fallback;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function remapId(raw: unknown, map: Map<number, number>): number | null {
  const oldId = asOptionalInt(raw);
  if (oldId === null) return null;
  return map.get(oldId) ?? null;
}

export async function buildBackupSnapshotObject(
  userId: string,
  options?: {
    includeAttachments?: boolean;
  }
) {
  await ensureDbReady();
  const [
    settingsRows,
    accountRows,
    categoryRows,
    overrideRows,
    monthlyPlanRows,
    loanRows,
    goalRows,
    recurringRows,
    transactionRows,
    splitRows,
    attachmentRows,
    presetRows,
    fxRows,
    holdingRows,
    snapshotRows,
    reportRows,
    reviewRows,
    alertRuleRows,
    webhookRows,
  ] = await Promise.all([
    db.select().from(settings).where(eq(settings.userId, userId)),
    db.select().from(accounts).where(eq(accounts.userId, userId)),
    db.select().from(categories).where(eq(categories.userId, userId)),
    db.select().from(categoryBudgetOverrides).where(eq(categoryBudgetOverrides.userId, userId)),
    db.select().from(monthlyPlans).where(eq(monthlyPlans.userId, userId)),
    db.select().from(loans).where(eq(loans.userId, userId)),
    db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)),
    db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, userId)),
    db.select().from(transactions).where(eq(transactions.userId, userId)),
    db.select().from(transactionSplits).where(eq(transactionSplits.userId, userId)),
    db.select().from(attachments).where(eq(attachments.userId, userId)),
    db.select().from(csvPresets).where(eq(csvPresets.userId, userId)),
    db.select().from(fxRates).where(eq(fxRates.userId, userId)),
    db.select().from(holdings).where(eq(holdings.userId, userId)),
    db.select().from(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId)),
    db.select().from(aiReports).where(eq(aiReports.userId, userId)),
    db.select().from(statementReviews).where(eq(statementReviews.userId, userId)),
    db.select().from(alertRules).where(eq(alertRules.userId, userId)),
    db.select().from(webhookTargets).where(eq(webhookTargets.userId, userId)),
  ]);

  const attachmentFiles: Record<string, string> = {};
  if (options?.includeAttachments) {
    for (const att of attachmentRows) {
      try {
        const buf = await readAttachmentFile(userId, att.profileId, att.storedName);
        attachmentFiles[`${att.profileId}/${att.storedName}`] = buf.toString('base64');
      } catch {
        // Skip missing file on disk without aborting the entire snapshot
      }
    }
  }

  return {
    schemaVersion: 4,
    exportedAt: new Date().toISOString(),
    data: {
      settings: settingsRows.map((s) => ({
        ...s,
        nineRouterApiKey: '',
      })),
      accounts: accountRows,
      categories: categoryRows,
      categoryBudgetOverrides: overrideRows,
      monthlyPlans: monthlyPlanRows,
      loans: loanRows,
      savingsGoals: goalRows,
      recurringTransactions: recurringRows,
      transactions: transactionRows,
      transactionSplits: splitRows,
      attachments: attachmentRows,
      attachmentFiles,
      csvPresets: presetRows,
      fxRates: fxRows,
      holdings: holdingRows,
      netWorthSnapshots: snapshotRows,
      aiReports: reportRows,
      statementReviews: reviewRows,
      alertRules: alertRuleRows,
      webhookTargets: webhookRows.map((w) => ({ ...w, token: '' })),
    },
  };
}

export async function restoreBackupSnapshotObject(userId: string, snapshot: BackupSnapshot) {
  await ensureDbReady();
  const { activeProfileId: targetProfileId } = await provisionNewUser(userId);
  const d = snapshot.data;
  const pendingFileWrites: Array<{
    profileId: number;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    storedName: string;
  }> = [];

  await db.transaction(async (tx) => {
    await lockRefundLinks(tx, userId);
    const [existingCfg] = await tx.select().from(settings).where(eq(settings.userId, userId));

    await tx.delete(attachments).where(eq(attachments.userId, userId));
    await tx.delete(statementReviews).where(eq(statementReviews.userId, userId));
    await tx.delete(transactionSplits).where(eq(transactionSplits.userId, userId));
    await tx.delete(transactions).where(eq(transactions.userId, userId));
    await tx.delete(holdings).where(eq(holdings.userId, userId));
    await tx.delete(recurringTransactions).where(eq(recurringTransactions.userId, userId));
    await tx.delete(loans).where(eq(loans.userId, userId));
    await tx.delete(savingsGoals).where(eq(savingsGoals.userId, userId));
    await tx.delete(accounts).where(eq(accounts.userId, userId));
    await tx.delete(categoryBudgetOverrides).where(eq(categoryBudgetOverrides.userId, userId));
    await tx.delete(monthlyPlans).where(eq(monthlyPlans.userId, userId));
    await tx.delete(categories).where(eq(categories.userId, userId));
    await tx.delete(csvPresets).where(eq(csvPresets.userId, userId));
    await tx.delete(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId));
    await tx.delete(aiReports).where(eq(aiReports.userId, userId));
    await tx.delete(alertRules).where(eq(alertRules.userId, userId));
    await tx.delete(webhookTargets).where(eq(webhookTargets.userId, userId));

    if (d.settings.length > 0) {
      const s = d.settings[0];
      await tx
        .update(settings)
        .set({
          currency: asStr(s.currency, 'USD'),
          theme: asStr(s.theme, 'system'),
          emergencyFundTargetMonths: asInt(s.emergencyFundTargetMonths, 6),
          needsTargetPct: asInt(s.needsTargetPct, 50),
          wantsTargetPct: asInt(s.wantsTargetPct, 30),
          savingsTargetPct: asInt(s.savingsTargetPct, 20),
          nineRouterBaseUrl: asStr(
            s.nineRouterBaseUrl,
            existingCfg?.nineRouterBaseUrl || 'http://localhost:20128/v1'
          ),
          nineRouterApiKey: existingCfg?.nineRouterApiKey || '',
          nineRouterModel: asStr(s.nineRouterModel, existingCfg?.nineRouterModel ?? ''),
          nineRouterFastModel: asStr(s.nineRouterFastModel, existingCfg?.nineRouterFastModel ?? ''),
          nineRouterReasoningModel: asStr(
            s.nineRouterReasoningModel,
            existingCfg?.nineRouterReasoningModel ?? ''
          ),
          nineRouterVisionModel: asStr(
            s.nineRouterVisionModel,
            existingCfg?.nineRouterVisionModel ?? ''
          ),
          dailySpendingEnabled: asBool(s.dailySpendingEnabled, true),
          incomeRecognitionMode:
            s.incomeRecognitionMode === 'received_only' ? 'received_only' : 'planned',
          incomeSurplusBehavior:
            s.incomeSurplusBehavior === 'safe_to_spend' ? 'safe_to_spend' : 'savings',
          updatedAt: new Date().toISOString(),
        })
        .where(eq(settings.userId, userId));
    }

    if (d.fxRates.length > 0) {
      await tx.delete(fxRates).where(eq(fxRates.userId, userId));
      await tx
        .insert(fxRates)
        .values(
          d.fxRates.map((r) => ({
            userId,
            currency: asStr(r.currency, 'USD').toUpperCase(),
            rateToBase: asNum(r.rateToBase, 1),
            updatedAt: asStr(r.updatedAt, new Date().toISOString()),
          }))
        )
        .onConflictDoNothing();
    }

    const accIdMap = new Map<number, number>();
    for (const row of d.accounts) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(accounts)
        .values({
          userId,
          profileId: targetProfileId,
          name: asStr(row.name, 'Account'),
          type: asStr(row.type, 'checking'),
          balance: asInt(row.balance, 0),
          currency: asStr(row.currency, ''),
          creditLimit: asInt(row.creditLimit, 0),
          statementClosingDay: asOptionalInt(row.statementClosingDay),
          paymentDueDay: asOptionalInt(row.paymentDueDay),
          isLiquid: asBool(row.isLiquid, true),
          institution: asStr(row.institution, ''),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        })
        .returning({ id: accounts.id });
      if (oldId !== null) accIdMap.set(oldId, inserted.id);
    }

    const catIdMap = new Map<number, number>();
    for (const row of d.categories) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(categories)
        .values({
          userId,
          name: asStr(row.name, 'Category'),
          type: asStr(row.type, 'expense'),
          bucket: asStr(row.bucket, 'wants'),
          isFixed: asBool(row.isFixed, false),
          monthlyBudget: asInt(row.monthlyBudget, 0),
          rolloverEnabled: asBool(row.rolloverEnabled, false),
          color: asStr(row.color, '#0ea5e9'),
          icon: asStr(row.icon, 'tag'),
        })
        .returning({ id: categories.id });
      if (oldId !== null) catIdMap.set(oldId, inserted.id);
    }

    for (const row of d.categoryBudgetOverrides) {
      const mappedCatId = remapId(row.categoryId, catIdMap);
      if (mappedCatId === null) continue;
      await tx
        .insert(categoryBudgetOverrides)
        .values({
          userId,
          profileId: targetProfileId,
          categoryId: mappedCatId,
          month: asStr(row.month, ''),
          amount: asInt(row.amount, 0),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        })
        .onConflictDoNothing();
    }

    for (const row of d.monthlyPlans) {
      const monthStr = asStr(row.month, '');
      if (!/^\d{4}-\d{2}$/.test(monthStr)) continue;
      await tx
        .insert(monthlyPlans)
        .values({
          userId,
          profileId: targetProfileId,
          month: monthStr,
          expectedIncomeOverride: asOptionalInt(row.expectedIncomeOverride),
          bufferMinor: asInt(row.bufferMinor, 0),
          extraSavingsMinor: asInt(row.extraSavingsMinor, 0),
          extraDebtMinor: asInt(row.extraDebtMinor, 0),
          notes: asStr(row.notes, ''),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        })
        .onConflictDoNothing();
    }

    const loanIdMap = new Map<number, number>();
    for (const row of d.loans) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(loans)
        .values({
          userId,
          profileId: targetProfileId,
          name: asStr(row.name, 'Loan'),
          lender: asStr(row.lender, ''),
          loanType: asStr(row.loanType, 'personal'),
          originalPrincipal: asInt(row.originalPrincipal, 0),
          currentBalance: asInt(row.currentBalance, 0),
          apr: asNum(row.apr, 0),
          minimumPayment: asInt(row.minimumPayment, 0),
          dueDay: asInt(row.dueDay, 15),
          termMonths: asInt(row.termMonths, 36),
          startDate: asStr(row.startDate, new Date().toISOString().slice(0, 10)),
          isActive: asBool(row.isActive, true),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        })
        .returning({ id: loans.id });
      if (oldId !== null) loanIdMap.set(oldId, inserted.id);
    }

    const goalIdMap = new Map<number, number>();
    for (const row of d.savingsGoals) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(savingsGoals)
        .values({
          userId,
          profileId: targetProfileId,
          name: asStr(row.name, 'Savings Goal'),
          targetAmount: asInt(row.targetAmount, 0),
          currentAmount: asInt(row.currentAmount, 0),
          targetDate: typeof row.targetDate === 'string' ? row.targetDate : null,
          monthlyContribution: asInt(row.monthlyContribution, 0),
          category: asStr(row.category, 'sinking_fund'),
          priority: asInt(row.priority, 1),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        })
        .returning({ id: savingsGoals.id });
      if (oldId !== null) goalIdMap.set(oldId, inserted.id);
    }

    const recIdMap = new Map<number, number>();
    for (const row of d.recurringTransactions) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(recurringTransactions)
        .values({
          userId,
          name: asStr(row.name, 'Recurring'),
          amount: asInt(row.amount, 0),
          type: asStr(row.type, 'expense'),
          frequency: asStr(row.frequency, 'monthly'),
          dayOfMonth: asInt(row.dayOfMonth, 1),
          dateRule: asStr(row.dateRule, 'fixed_day'),
          businessDayOffset: asInt(row.businessDayOffset, 2),
          nextDueDate: asStr(row.nextDueDate, new Date().toISOString().slice(0, 10)),
          categoryId: remapId(row.categoryId, catIdMap),
          accountId: remapId(row.accountId, accIdMap),
          autoPost: asBool(row.autoPost, false),
          isActive: asBool(row.isActive, true),
          profileId: targetProfileId,
          isPrimaryIncome: asBool(row.isPrimaryIncome, false),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
        })
        .returning({ id: recurringTransactions.id });
      if (oldId !== null) recIdMap.set(oldId, inserted.id);
    }

    const txIdMap = new Map<number, number>();
    for (const row of d.transactions) {
      const oldId = asOptionalInt(row.id);
      const [inserted] = await tx
        .insert(transactions)
        .values({
          userId,
          profileId: targetProfileId,
          date: asStr(row.date, new Date().toISOString().slice(0, 10)),
          amount: asInt(row.amount, 0),
          type: asStr(row.type, 'expense'),
          description: asStr(row.description, 'Transaction'),
          notes: asStr(row.notes, ''),
          tags: asStr(row.tags, '[]'),
          isTaxDeductible: asBool(row.isTaxDeductible, false),
          categoryId: remapId(row.categoryId, catIdMap),
          accountId: remapId(row.accountId, accIdMap),
          toAccountId: remapId(row.toAccountId, accIdMap),
          loanId: remapId(row.loanId, loanIdMap),
          goalId: remapId(row.goalId, goalIdMap),
          recurringId: remapId(row.recurringId, recIdMap),
          deletedAt: typeof row.deletedAt === 'string' ? row.deletedAt : null,
          createdAt: asStr(row.createdAt, new Date().toISOString()),
        })
        .returning({ id: transactions.id });
      if (oldId !== null) txIdMap.set(oldId, inserted.id);
    }

    for (const row of d.transactions) {
      if (row.refundOfTransactionId == null) continue;
      const refundId = remapId(row.id, txIdMap);
      const purchaseId = remapId(row.refundOfTransactionId, txIdMap);
      if (refundId === null || purchaseId === null) {
        throw new RefundLinkError('A refund link in this backup refers to a missing transaction.');
      }
      await tx.update(transactions).set({ refundOfTransactionId: purchaseId })
        .where(and(eq(transactions.id, refundId), eq(transactions.userId, userId)));
    }
    await validateRefundLinks(tx, userId);

    for (const row of d.transactionSplits) {
      const mappedTxId = remapId(row.transactionId, txIdMap);
      if (mappedTxId === null) continue;
      await tx.insert(transactionSplits).values({
        userId,
        transactionId: mappedTxId,
        categoryId: remapId(row.categoryId, catIdMap),
        amount: asInt(row.amount, 0),
        note: asStr(row.note, ''),
      });
    }

    for (const row of d.attachments) {
      const storedName = asStr(row.storedName, '');
      const origProfileId = asInt(row.profileId, 1);
      const fileName = asStr(row.fileName, 'receipt');
      const mimeType = asStr(row.mimeType, 'application/octet-stream');
      await tx.insert(attachments).values({
        userId,
        profileId: targetProfileId,
        transactionId: remapId(row.transactionId, txIdMap),
        loanId: remapId(row.loanId, loanIdMap),
        fileName,
        storedName,
        mimeType,
        sizeBytes: asInt(row.sizeBytes, 0),
        notes: asStr(row.notes, ''),
        createdAt: asStr(row.createdAt, new Date().toISOString()),
      });

      const b64 =
        d.attachmentFiles[`${origProfileId}/${storedName}`] ||
        d.attachmentFiles[`${targetProfileId}/${storedName}`];
      if (b64 && storedName) {
        pendingFileWrites.push({
          profileId: targetProfileId,
          fileName,
          mimeType,
          buffer: Buffer.from(b64, 'base64'),
          storedName,
        });
      }
    }

    for (const review of d.statementReviews) {
      const mappedAccountId = accIdMap.get(review.accountId);
      if (!mappedAccountId) continue;
      const remappedRows = review.statementRows.map((sr) =>
        sr.match && txIdMap.has(sr.match.id)
          ? { ...sr, match: { ...sr.match, id: txIdMap.get(sr.match.id)! } }
          : sr
      );
      await tx.insert(statementReviews).values({
        userId,
        accountId: mappedAccountId,
        month: review.month,
        currency: review.currency,
        startDate: review.startDate,
        endDate: review.endDate,
        openingBalance: review.openingBalance,
        closingBalance: review.closingBalance,
        statementRows: remappedRows,
        completedAt: review.completedAt,
      });
    }

    if (d.csvPresets.length > 0) {
      await tx.insert(csvPresets).values(
        d.csvPresets.map((row) => ({
          userId,
          name: asStr(row.name, 'CSV Preset'),
          dateCol: asInt(row.dateCol, 0),
          descCol: asInt(row.descCol, 1),
          amountCol: asInt(row.amountCol, 2),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
        }))
      );
    }

    if (d.holdings.length > 0) {
      await tx.insert(holdings).values(
        d.holdings.map((row) => ({
          userId,
          accountId: remapId(row.accountId, accIdMap),
          symbol: asStr(row.symbol, 'VTI'),
          name: asStr(row.name, 'Holding'),
          assetClass: asStr(row.assetClass, 'etf'),
          quantity: asNum(row.quantity, 1),
          costBasis: asInt(row.costBasis, 0),
          marketValue: asInt(row.marketValue, 0),
          targetAllocationPct: asNum(row.targetAllocationPct, 0),
          currency: asStr(row.currency, ''),
          updatedAt: asStr(row.updatedAt, new Date().toISOString()),
        }))
      );
    }

    if (d.netWorthSnapshots.length > 0) {
      await tx
        .insert(netWorthSnapshots)
        .values(
          d.netWorthSnapshots.map((row) => ({
            userId,
            month: asStr(row.month, ''),
            totalAssets: asInt(row.totalAssets, 0),
            totalLiabilities: asInt(row.totalLiabilities, 0),
            netWorth: asInt(row.netWorth, 0),
            savingsRatePct: asNum(row.savingsRatePct, 0),
            monthlyIncome: asInt(row.monthlyIncome, 0),
            monthlyExpenses: asInt(row.monthlyExpenses, 0),
            createdAt: asStr(row.createdAt, new Date().toISOString()),
          }))
        )
        .onConflictDoNothing();
    }

    if (d.aiReports.length > 0) {
      await tx.insert(aiReports).values(
        d.aiReports.map((row) => ({
          userId,
          month: asStr(row.month, ''),
          reportType: asStr(row.reportType, 'monthly_breakdown'),
          model: asStr(row.model, ''),
          payloadJson: asStr(row.payloadJson, '{}'),
          responseJson: typeof row.responseJson === 'string' ? row.responseJson : null,
          rawMarkdown: asStr(row.rawMarkdown, ''),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
        }))
      );
    }

    if (d.alertRules.length > 0) {
      await tx.insert(alertRules).values(
        d.alertRules.map((row) => ({
          userId,
          profileId: targetProfileId,
          ruleType: asStr(row.ruleType, 'large_expense'),
          thresholdValue: asInt(row.thresholdValue, 0),
          isActive: asBool(row.isActive, true),
          createdAt: asStr(row.createdAt, new Date().toISOString()),
        }))
      );
    }

    if (d.webhookTargets.length > 0) {
      await tx.insert(webhookTargets).values(
        d.webhookTargets.map((row) => {
          const rawToken = asStr(row.token, '');
          return {
            userId,
            name: asStr(row.name, 'Webhook'),
            provider: asStr(row.provider, 'generic'),
            url: asStr(row.url, ''),
            token: rawToken ? encryptSecret(rawToken) : '',
            isEnabled: asBool(row.isEnabled, false),
            lastSentAt: typeof row.lastSentAt === 'string' ? row.lastSentAt : null,
            lastStatus: asStr(row.lastStatus, 'never'),
            lastError: asStr(row.lastError, ''),
            createdAt: asStr(row.createdAt, new Date().toISOString()),
          };
        })
      );
    }
  });

  for (const item of pendingFileWrites) {
    try {
      await saveAttachmentFile({
        userId,
        profileId: item.profileId,
        originalName: item.fileName,
        mimeType: item.mimeType,
        buffer: item.buffer,
        storedName: item.storedName,
      });
    } catch {
      // Skip invalid attachment file payloads
    }
  }

  return {
    accounts: d.accounts.length,
    categories: d.categories.length,
    transactions: d.transactions.length,
    loans: d.loans.length,
    holdings: d.holdings.length,
  };
}
