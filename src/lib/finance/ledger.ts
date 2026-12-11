import { and, eq, isNull, like, lte, sql } from 'drizzle-orm';
import { db, getUserActiveProfileId } from '@/db';
import {
  accounts,
  fxRates,
  loans,
  netWorthSnapshots,
  recurringTransactions,
  savingsGoals,
  settings,
  transactions,
} from '@/db/schema';
import {
  calculateTransferCreditMinor,
  resolveBaseCurrencyEffectMinor,
} from './currency';
import { calculateNetWorth, calculateSavingsRate } from './metrics';
import {
  advanceRecurringDueDate,
  type RecurringDateRule,
} from './recurring-dates';

export interface TransactionEffect {
  amount: number;
  type: string;
  accountId: number | null;
  toAccountId: number | null;
  loanId: number | null;
  goalId: number | null;
}

function getLocalCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

type LedgerDatabase = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function getFxRatesMap(userId: string, database: LedgerDatabase = db): Promise<Map<string, number>> {
  const rows = await database.select().from(fxRates).where(eq(fxRates.userId, userId));
  return new Map(rows.map((r) => [r.currency.toUpperCase(), r.rateToBase]));
}

/**
 * Applies (+1) or reverses (-1) the balance effects of a transaction on linked
 * accounts, loans, and savings goals owned by the given user.
 */
export async function applyTransactionEffects(
  userId: string,
  tx: TransactionEffect,
  direction: 1 | -1,
  database: LedgerDatabase = db
): Promise<void> {
  const delta = tx.amount * direction;
  const nowIso = new Date().toISOString();

  let fxContextPromise: Promise<{ baseCurrency: string; fxMap: Map<string, number> }> | null = null;
  const loadFxContext = () => {
    if (!fxContextPromise) {
      fxContextPromise = (async () => {
        const [cfg] = await database.select().from(settings).where(eq(settings.userId, userId));
        return {
          baseCurrency: (cfg?.currency || 'USD').trim().toUpperCase() || 'USD',
          fxMap: await getFxRatesMap(userId, database),
        };
      })();
    }
    return fxContextPromise;
  };

  const [fromAcc] = tx.accountId
    ? await database
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, tx.accountId), eq(accounts.userId, userId)))
    : [undefined];

  if (fromAcc) {
    let balanceChange = 0;
    if (fromAcc.type === 'credit_card') {
      balanceChange = tx.type === 'expense' ? delta : -delta;
    } else {
      balanceChange = tx.type === 'income' ? delta : -delta;
    }
    await database
      .update(accounts)
      .set({ balance: fromAcc.balance + balanceChange, updatedAt: nowIso })
      .where(and(eq(accounts.id, fromAcc.id), eq(accounts.userId, userId)));
  }

  if (tx.type === 'transfer' && tx.toAccountId) {
    const [toAcc] = await database
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, tx.toAccountId), eq(accounts.userId, userId)));
    if (toAcc) {
      let creditMinor = tx.amount;
      if (
        fromAcc &&
        (fromAcc.currency || '').trim().toUpperCase() !==
          (toAcc.currency || '').trim().toUpperCase()
      ) {
        const { baseCurrency, fxMap } = await loadFxContext();
        const fromCurrency = (fromAcc.currency || baseCurrency).toUpperCase();
        const toCurrency = (toAcc.currency || baseCurrency).toUpperCase();
        creditMinor = calculateTransferCreditMinor({
          amountMinor: tx.amount,
          fromCurrency,
          toCurrency,
          fxRates: fxMap,
        }).convertedMinor;
      }
      const toDelta = creditMinor * direction;
      const toChange = toAcc.type === 'credit_card' ? -toDelta : toDelta;
      await database
        .update(accounts)
        .set({ balance: toAcc.balance + toChange, updatedAt: nowIso })
        .where(and(eq(accounts.id, toAcc.id), eq(accounts.userId, userId)));
    }
  }

  const hasLoanEffect = Boolean(tx.loanId && tx.type !== 'income');
  const hasGoalEffect = Boolean(tx.goalId);
  let baseDelta = delta;
  if ((hasLoanEffect || hasGoalEffect) && fromAcc?.currency?.trim()) {
    const { baseCurrency, fxMap } = await loadFxContext();
    const baseAmountMinor = resolveBaseCurrencyEffectMinor({
      amountMinor: tx.amount,
      accountCurrency: fromAcc.currency,
      baseCurrency,
      fxRates: fxMap,
    });
    baseDelta = baseAmountMinor * direction;
  }

  if (hasLoanEffect && tx.loanId) {
    const [loan] = await database
      .select()
      .from(loans)
      .where(and(eq(loans.id, tx.loanId), eq(loans.userId, userId)));
    if (loan) {
      const nextBalance = Math.max(0, loan.currentBalance - baseDelta);
      await database
        .update(loans)
        .set({
          currentBalance: nextBalance,
          isActive: nextBalance > 0,
          updatedAt: nowIso,
        })
        .where(and(eq(loans.id, loan.id), eq(loans.userId, userId)));
    }
  }

  if (hasGoalEffect && tx.goalId) {
    const [goal] = await database
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, tx.goalId), eq(savingsGoals.userId, userId)));
    if (goal) {
      const nextAmount = Math.max(0, goal.currentAmount + baseDelta);
      await database
        .update(savingsGoals)
        .set({ currentAmount: nextAmount, updatedAt: nowIso })
        .where(and(eq(savingsGoals.id, goal.id), eq(savingsGoals.userId, userId)));
    }
  }
}

export async function syncCurrentNetWorthSnapshot(
  userId: string,
  targetMonth?: string
): Promise<void> {
  const month =
    targetMonth && /^\d{4}-\d{2}$/.test(targetMonth)
      ? targetMonth
      : getLocalCurrentYearMonth();

  const [[cfg], allAccounts, activeLoans, fxMap, monthTxs] = await Promise.all([
    db.select().from(settings).where(eq(settings.userId, userId)),
    db.select().from(accounts).where(eq(accounts.userId, userId)),
    db.select().from(loans).where(and(eq(loans.userId, userId), eq(loans.isActive, true))),
    getFxRatesMap(userId),
    db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          isNull(transactions.deletedAt),
          like(transactions.date, `${month}%`)
        )
      ),
  ]);

  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  for (const tx of monthTxs) {
    if (tx.type === 'income') monthlyIncome += tx.amount;
    else if (tx.type === 'expense') monthlyExpenses += tx.amount;
  }

  const nw = calculateNetWorth(allAccounts, activeLoans, cfg?.currency ?? 'USD', fxMap);
  const savingsRatePct = calculateSavingsRate(monthlyIncome, monthlyExpenses);
  const nowIso = new Date().toISOString();

  await db
    .insert(netWorthSnapshots)
    .values({
      userId,
      month,
      totalAssets: nw.totalAssets,
      totalLiabilities: nw.totalLiabilities,
      netWorth: nw.netWorth,
      savingsRatePct,
      monthlyIncome,
      monthlyExpenses,
      createdAt: nowIso,
    })
    .onConflictDoUpdate({
      target: [netWorthSnapshots.userId, netWorthSnapshots.month],
      set: {
        totalAssets: nw.totalAssets,
        totalLiabilities: nw.totalLiabilities,
        netWorth: nw.netWorth,
        savingsRatePct,
        monthlyIncome,
        monthlyExpenses,
      },
    });
}

export async function insertTransactionWithEffects(
  values: typeof transactions.$inferInsert
) {
  const [created] = await db.insert(transactions).values(values).returning();
  await applyTransactionEffects(
    created.userId,
    {
      amount: created.amount,
      type: created.type,
      accountId: created.accountId,
      toAccountId: created.toAccountId,
      loanId: created.loanId,
      goalId: created.goalId,
    },
    1
  );
  await syncCurrentNetWorthSnapshot(created.userId);
  return created;
}

export function advanceDueDate(
  dateStr: string,
  frequency: string,
  dateRule: RecurringDateRule = 'fixed_day',
  businessDayOffset = 2
): string {
  return advanceRecurringDueDate(dateStr, frequency, dateRule, businessDayOffset);
}

/**
 * Automatically posts due recurring transactions for a user whose `autoPost` flag is true
 * and `nextDueDate <= today` (capped at 12 catch-up occurrences per rule).
 */
export async function processAutoPostRecurring(userId: string): Promise<{ postedCount: number }> {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dueRules, activeProfileId] = await Promise.all([
    db
      .select()
      .from(recurringTransactions)
      .where(
        and(
          eq(recurringTransactions.userId, userId),
          eq(recurringTransactions.isActive, true),
          eq(recurringTransactions.autoPost, true),
          lte(recurringTransactions.nextDueDate, todayStr)
        )
      ),
    getUserActiveProfileId(userId),
  ]);

  let postedCount = 0;

  for (const rule of dueRules) {
    let nextDue = rule.nextDueDate;
    let guard = 0;
    while (nextDue <= todayStr && guard < 12) {
      await insertTransactionWithEffects({
        userId,
        profileId: activeProfileId,
        date: nextDue,
        amount: rule.amount,
        type: rule.type,
        description: rule.name,
        notes: 'Auto-posted from recurring schedule',
        tags: JSON.stringify(['recurring', 'auto-posted']),
        isTaxDeductible: false,
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: rule.id,
        createdAt: new Date().toISOString(),
      });
      nextDue = advanceDueDate(
        nextDue,
        rule.frequency,
        (rule.dateRule as RecurringDateRule) || 'fixed_day',
        rule.businessDayOffset ?? 2
      );
      postedCount++;
      guard++;
    }

    if (nextDue !== rule.nextDueDate) {
      await db
        .update(recurringTransactions)
        .set({ nextDueDate: nextDue })
        .where(
          and(
            eq(recurringTransactions.id, rule.id),
            eq(recurringTransactions.userId, userId)
          )
        );
    }
  }

  return { postedCount };
}

export function parseTagsJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export { sql };
