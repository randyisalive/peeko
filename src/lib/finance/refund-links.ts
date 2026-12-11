import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, ious, settings, transactions } from '@/db/schema';
import { resolveTransactionCurrency } from './currency';
import { refundAmounts } from './refund-math';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = typeof transactions.$inferSelect;

export class RefundLinkError extends Error {}

export async function lockRefundLinks(tx: Tx, userId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(19005, hashtext(${userId}))`);
}

export async function refundCurrencies(database: Tx | typeof db, userId: string) {
  const [config] = await database.select({ currency: settings.currency }).from(settings).where(eq(settings.userId, userId));
  const accountRows = await database.select({ id: accounts.id, currency: accounts.currency })
    .from(accounts).where(eq(accounts.userId, userId));
  const byId = new Map(accountRows.map(({ id, currency }) => [id, currency]));
  return (row: Pick<Row, 'accountId'>) => resolveTransactionCurrency({
    accountCurrency: row.accountId === null ? undefined : byId.get(row.accountId),
    workspaceCurrency: config?.currency,
  });
}

export async function validateRefundLinks(tx: Tx, userId: string) {
  const linked = await tx.select().from(transactions)
    .where(and(eq(transactions.userId, userId), isNotNull(transactions.refundOfTransactionId)));
  if (!linked.length) return;

  const ids = [...new Set(linked.map((row) => row.refundOfTransactionId!))];
  const purchases = await tx.select().from(transactions)
    .where(and(eq(transactions.userId, userId), inArray(transactions.id, ids)));
  const currencyOf = await refundCurrencies(tx, userId);
  const tracked = await tx.select({ id: ious.transactionId }).from(ious)
    .where(and(eq(ious.userId, userId), inArray(ious.transactionId, [...ids, ...linked.map((row) => row.id)])));
  if (tracked.length) {
    throw new RefundLinkError('This transaction is tracked in IOUs & Reimbursements. Use that tracker for this money.');
  }
  const purchasesById = new Map(purchases.map((row) => [row.id, row]));
  const refundsByPurchase = new Map<number, Row[]>();
  for (const refund of linked) {
    const purchase = purchasesById.get(refund.refundOfTransactionId!);
    if (!Number.isSafeInteger(refund.amount) || refund.amount <= 0) {
      throw new RefundLinkError('A refund must have a positive amount in minor units.');
    }
    if (!purchase || purchase.type !== 'expense' || refund.type !== 'income' ||
        purchase.profileId !== refund.profileId || currencyOf(purchase) !== currencyOf(refund)) {
      throw new RefundLinkError('A refund must link income to a purchase in the same profile and currency. Unlink the refund before making this change.');
    }
    const group = refundsByPurchase.get(purchase.id) ?? [];
    group.push(refund);
    refundsByPurchase.set(purchase.id, group);
  }
  for (const purchase of purchases) {
    if (refundAmounts(purchase.amount, refundsByPurchase.get(purchase.id) ?? []).reserved > purchase.amount) {
      throw new RefundLinkError('Linked refunds, including refunds in Trash, cannot exceed the original purchase amount.');
    }
  }
}
