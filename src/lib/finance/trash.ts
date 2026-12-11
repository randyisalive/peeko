import { and, desc, eq, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, attachments, statementReviews, transactions } from '@/db/schema';
import { applyTransactionEffects, syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';
import { lockRefundLinks } from './refund-links';
import { deleteAttachmentFile } from '@/lib/sync/attachments-storage';

export const TRASH_RETENTION_DAYS = 30;

export function getTrashCutoffIso(now = new Date()): string {
  return new Date(now.getTime() - TRASH_RETENTION_DAYS * 86_400_000).toISOString();
}

export interface ImpactedStatementReview {
  accountId: number;
  accountName: string;
  month: string;
}

/**
 * Checks whether deleting/modifying the given transactions impacts any saved statement reviews
 * owned by the given user.
 */
export async function findImpactedStatementReviews(
  userId: string,
  rows: Array<typeof transactions.$inferSelect>
): Promise<ImpactedStatementReview[]> {
  if (rows.length === 0) return [];
  const accountIdSet = new Set<number>();
  const txIdSet = new Set<number>();
  const accountMonthKeys = new Set<string>();

  for (const row of rows) {
    txIdSet.add(row.id);
    const ym = row.date.slice(0, 7);
    if (row.accountId) {
      accountIdSet.add(row.accountId);
      accountMonthKeys.add(`${row.accountId}:${ym}`);
    }
    if (row.toAccountId) {
      accountIdSet.add(row.toAccountId);
      accountMonthKeys.add(`${row.toAccountId}:${ym}`);
    }
  }

  if (accountIdSet.size === 0) return [];

  const [reviewRows, accountRows] = await Promise.all([
    db
      .select()
      .from(statementReviews)
      .where(
        and(
          eq(statementReviews.userId, userId),
          inArray(statementReviews.accountId, Array.from(accountIdSet))
        )
      ),
    db
      .select({ id: accounts.id, name: accounts.name })
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, userId),
          inArray(accounts.id, Array.from(accountIdSet))
        )
      ),
  ]);

  const accNameMap = new Map(accountRows.map((a) => [a.id, a.name]));
  const impacted: ImpactedStatementReview[] = [];

  for (const rev of reviewRows) {
    const matchedRowImpacted = rev.statementRows.some(
      (sr) => sr.match && txIdSet.has(sr.match.id)
    );
    const sameAccountMonth = accountMonthKeys.has(`${rev.accountId}:${rev.month}`);
    if (matchedRowImpacted || sameAccountMonth) {
      impacted.push({
        accountId: rev.accountId,
        accountName: accNameMap.get(rev.accountId) ?? `Account #${rev.accountId}`,
        month: rev.month,
      });
    }
  }

  return impacted;
}

/**
 * Soft-deletes active transactions owned by `userId`, reverses their balance effects,
 * syncs net worth, and reports any impacted statement reviews.
 */
export async function softDeleteTransactionsByIds(
  userId: string,
  ids: number[]
): Promise<{
  softDeletedIds: number[];
  impactedStatementReviews: ImpactedStatementReview[];
}> {
  if (ids.length === 0) {
    return { softDeletedIds: [], impactedStatementReviews: [] };
  }

  const rows = await db.transaction(async (tx) => {
    await lockRefundLinks(tx, userId);
    const rows = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.id, ids),
          isNull(transactions.deletedAt)
        )
      );

    if (rows.length === 0) {
      return [];
    }

    const nowIso = new Date().toISOString();
    const targetIds = rows.map((r) => r.id);

    for (const row of rows) {
      await applyTransactionEffects(userId, row, -1, tx);
    }

    await tx
      .update(transactions)
      .set({ deletedAt: nowIso })
      .where(and(eq(transactions.userId, userId), inArray(transactions.id, targetIds)));

    return rows;
  });
  if (!rows.length) return { softDeletedIds: [], impactedStatementReviews: [] };
  const targetIds = rows.map((row) => row.id);
  await syncCurrentNetWorthSnapshot(userId);
  const impactedStatementReviews = await findImpactedStatementReviews(userId, rows);

  return {
    softDeletedIds: targetIds,
    impactedStatementReviews,
  };
}

/**
 * Restores soft-deleted transactions owned by `userId` and re-applies their balance effects.
 */
export async function restoreTransactionsByIds(
  userId: string,
  ids: number[]
): Promise<{
  restoredIds: number[];
}> {
  if (ids.length === 0) {
    return { restoredIds: [] };
  }

  const rows = await db.transaction(async (tx) => {
    await lockRefundLinks(tx, userId);
    const rows = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.id, ids),
          isNotNull(transactions.deletedAt)
        )
      );

    if (rows.length === 0) {
      return [];
    }

    const targetIds = rows.map((r) => r.id);
    await tx
      .update(transactions)
      .set({ deletedAt: null })
      .where(and(eq(transactions.userId, userId), inArray(transactions.id, targetIds)));

    for (const row of rows) {
      await applyTransactionEffects(userId, row, 1, tx);
    }

    return rows;
  });
  if (!rows.length) return { restoredIds: [] };
  const targetIds = rows.map((row) => row.id);
  await syncCurrentNetWorthSnapshot(userId);
  return { restoredIds: targetIds };
}

/**
 * Permanently purges soft-deleted transactions owned by `userId`
 * and removes transaction-only receipt attachment files.
 */
export async function purgeTrashedTransactions(
  userId: string,
  options?: {
    ids?: number[];
    profileId?: number;
  }
): Promise<{ purgedCount: number }> {
  const conditions = [eq(transactions.userId, userId), isNotNull(transactions.deletedAt)];
  if (options?.ids && options.ids.length > 0) {
    conditions.push(inArray(transactions.id, options.ids));
  } else {
    conditions.push(lte(transactions.deletedAt, getTrashCutoffIso()));
  }
  if (options?.profileId && options.profileId > 0) {
    conditions.push(eq(transactions.profileId, options.profileId));
  }

  const rowsToPurge = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(...conditions));

  if (rowsToPurge.length === 0) {
    return { purgedCount: 0 };
  }

  const purgeIds = rowsToPurge.map((r) => r.id);
  const linkedAttachments = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.userId, userId), inArray(attachments.transactionId, purgeIds)));

  for (const att of linkedAttachments) {
    if (att.loanId === null) {
      await db
        .delete(attachments)
        .where(and(eq(attachments.id, att.id), eq(attachments.userId, userId)));
      await deleteAttachmentFile(userId, att.profileId, att.storedName);
    }
  }

  await db
    .delete(transactions)
    .where(and(eq(transactions.userId, userId), inArray(transactions.id, purgeIds)));
  return { purgedCount: purgeIds.length };
}

/**
 * Lists soft-deleted transactions owned by `userId` within the 30-day recovery window.
 */
export async function listTrashedTransactions(userId: string, profileId?: number) {
  await purgeTrashedTransactions(userId);

  const conditions = [eq(transactions.userId, userId), isNotNull(transactions.deletedAt)];
  if (profileId && profileId > 0) {
    conditions.push(eq(transactions.profileId, profileId));
  }

  return db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.deletedAt), desc(transactions.id));
}
