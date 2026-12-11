export type DailySpendingType = 'income' | 'expense' | 'transfer';

export interface DailySpendingSplit {
  categoryId: number | null;
  categoryName: string;
  amount: number;
}

export interface DailySpendingTransaction {
  id: number;
  date: string;
  amount: number;
  type: DailySpendingType;
  description: string;
  refundOfTransactionId?: number | null;
  notes?: string | null;
  tags?: string[];
  categoryId: number | null;
  categoryName: string;
  accountCurrency?: string | null;
  splits?: DailySpendingSplit[];
}

export interface DailyMoneyTotal {
  currency: string;
  amount: number;
}

export interface DailyCategoryTotal extends DailyMoneyTotal {
  categoryId: number | null;
  categoryName: string;
}

export interface DailySpendingSummary {
  date: string;
  expenseTotals: DailyMoneyTotal[];
  incomeTotals: DailyMoneyTotal[];
  refundTotals: DailyMoneyTotal[];
  transactionCount: number;
  categoryBreakdown: DailyCategoryTotal[];
}

const REFUND_TEXT = /\b(?:refund(?:ed)?|reimburse(?:d|ments?)?|returned)\b/i;

function currencyCode(value?: string | null): string {
  return value?.trim().toUpperCase() || 'USD';
}

function addMoney(totals: Map<string, number>, currency: string, amount: number) {
  totals.set(currency, (totals.get(currency) ?? 0) + Math.round(amount));
}

export function isRefund(transaction: DailySpendingTransaction): boolean {
  if (transaction.type !== 'income') return false;
  if (transaction.refundOfTransactionId != null) return true;
  const searchable = [
    transaction.description,
    transaction.notes ?? '',
    transaction.categoryName,
    ...(transaction.tags ?? []),
  ].join(' ');
  return REFUND_TEXT.test(searchable);
}

function sortedTotals(totals: Map<string, number>): DailyMoneyTotal[] {
  return [...totals]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function summarize(date: string, transactions: DailySpendingTransaction[]): DailySpendingSummary {
  const expenses = new Map<string, number>();
  const income = new Map<string, number>();
  const refunds = new Map<string, number>();
  const categories = new Map<string, DailyCategoryTotal>();

  for (const transaction of transactions) {
    const currency = currencyCode(transaction.accountCurrency);

    if (transaction.type === 'expense') {
      addMoney(expenses, currency, transaction.amount);
      const splits = transaction.splits ?? [];
      const categoryItems = splits.length > 0
        ? splits
        : [{
            categoryId: transaction.categoryId,
            categoryName: transaction.categoryName || 'Uncategorized',
            amount: transaction.amount,
          }];

      for (const item of categoryItems) {
        const categoryName = item.categoryName || 'Uncategorized';
        const key = `${currency}:${item.categoryId ?? 'uncategorized'}:${categoryName}`;
        const current = categories.get(key);
        categories.set(key, {
          categoryId: item.categoryId,
          categoryName,
          currency,
          amount: (current?.amount ?? 0) + Math.round(item.amount),
        });
      }
    } else if (transaction.type === 'income') {
      addMoney(isRefund(transaction) ? refunds : income, currency, transaction.amount);
    }
  }

  return {
    date,
    expenseTotals: sortedTotals(expenses),
    incomeTotals: sortedTotals(income),
    refundTotals: sortedTotals(refunds),
    transactionCount: transactions.length,
    categoryBreakdown: [...categories.values()].sort(
      (a, b) => a.currency.localeCompare(b.currency) || b.amount - a.amount || a.categoryName.localeCompare(b.categoryName)
    ),
  };
}

export function summarizeDailySpending(
  transactions: DailySpendingTransaction[],
  date: string
): DailySpendingSummary {
  return summarize(date, transactions.filter((transaction) => transaction.date === date));
}

export function daysInMonth(month: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return 0;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return 0;
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

export function shiftIsoDate(date: string, dayOffset: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match || !Number.isInteger(dayOffset)) return date;
  const shifted = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + dayOffset));
  if (Number.isNaN(shifted.getTime())) return date;
  return shifted.toISOString().slice(0, 10);
}

export function buildDailySpendingCalendar(
  month: string,
  transactions: DailySpendingTransaction[]
): DailySpendingSummary[] {
  const days = daysInMonth(month);
  if (days === 0) return [];

  const entriesByDate = new Map<string, DailySpendingTransaction[]>();
  for (const transaction of transactions) {
    if (!transaction.date.startsWith(`${month}-`)) continue;
    const rows = entriesByDate.get(transaction.date) ?? [];
    rows.push(transaction);
    entriesByDate.set(transaction.date, rows);
  }

  return Array.from({ length: days }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    const date = `${month}-${day}`;
    return summarize(date, entriesByDate.get(date) ?? []);
  });
}

export function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
