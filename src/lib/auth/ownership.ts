import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import {
  accounts,
  categories,
  loans,
  recurringTransactions,
  savingsGoals,
  transactions,
} from '@/db/schema';

export interface ForeignKeyOwnershipCheck {
  accountId?: number | null;
  toAccountId?: number | null;
  categoryId?: number | null;
  loanId?: number | null;
  goalId?: number | null;
  recurringId?: number | null;
  transactionId?: number | null;
}

/**
 * Verifies that every non-null foreign key reference provided by a client belongs to `userId`.
 * Returns an error message naming the missing resource, or `null` if all references are valid.
 */
export async function validateOwnedReferences(
  userId: string,
  refs: ForeignKeyOwnershipCheck
): Promise<string | null> {
  const checks: Array<{ label: string; promise: Promise<unknown[]> }> = [];

  if (refs.accountId != null) {
    checks.push({
      label: 'Account',
      promise: db
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, refs.accountId), eq(accounts.userId, userId))),
    });
  }
  if (refs.toAccountId != null) {
    checks.push({
      label: 'Destination account',
      promise: db
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, refs.toAccountId), eq(accounts.userId, userId))),
    });
  }
  if (refs.categoryId != null) {
    checks.push({
      label: 'Category',
      promise: db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, refs.categoryId), eq(categories.userId, userId))),
    });
  }
  if (refs.loanId != null) {
    checks.push({
      label: 'Loan',
      promise: db
        .select({ id: loans.id })
        .from(loans)
        .where(and(eq(loans.id, refs.loanId), eq(loans.userId, userId))),
    });
  }
  if (refs.goalId != null) {
    checks.push({
      label: 'Savings goal',
      promise: db
        .select({ id: savingsGoals.id })
        .from(savingsGoals)
        .where(and(eq(savingsGoals.id, refs.goalId), eq(savingsGoals.userId, userId))),
    });
  }
  if (refs.recurringId != null) {
    checks.push({
      label: 'Recurring schedule',
      promise: db
        .select({ id: recurringTransactions.id })
        .from(recurringTransactions)
        .where(
          and(
            eq(recurringTransactions.id, refs.recurringId),
            eq(recurringTransactions.userId, userId)
          )
        ),
    });
  }
  if (refs.transactionId != null) {
    checks.push({
      label: 'Transaction',
      promise: db
        .select({ id: transactions.id })
        .from(transactions)
        .where(and(eq(transactions.id, refs.transactionId), eq(transactions.userId, userId))),
    });
  }

  if (checks.length === 0) return null;
  const results = await Promise.all(checks.map((c) => c.promise));
  for (let i = 0; i < checks.length; i++) {
    if (results[i].length === 0) {
      return `${checks[i].label} not found`;
    }
  }
  return null;
}
