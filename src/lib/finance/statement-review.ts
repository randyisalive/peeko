import { z } from 'zod';

export const statementDateSchema = z.iso.date();
export const statementMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const statementMoneySchema = z.number().int().min(-1_000_000_000_000_000).max(1_000_000_000_000_000);

export const postingSchema = z.object({
  id: z.number().int().positive(),
  date: statementDateSchema,
  description: z.string(),
  signedAmount: statementMoneySchema,
});

export const statementEntrySchema = z.object({
  date: statementDateSchema,
  description: z.string().trim().min(1).max(200),
  signedAmount: statementMoneySchema.refine((amount) => amount !== 0),
});

export const storedStatementEntrySchema = statementEntrySchema.extend({
  key: z.uuid(),
  match: postingSchema.nullable(),
});

export type Posting = z.infer<typeof postingSchema>;
export type StatementEntry = z.infer<typeof statementEntrySchema>;
export type StoredStatementEntry = z.infer<typeof storedStatementEntrySchema>;

export interface StatementBalances {
  startDate: string;
  endDate: string;
  openingBalance: number;
  closingBalance: number;
}

export function accountPosting(
  row: { id: number; date: string; description: string; amount: number; type: string; accountId: number | null; toAccountId: number | null },
  accountId: number,
): Posting | null {
  const isSource = row.accountId === accountId;
  const isDestination = row.type === 'transfer' && row.toAccountId === accountId;
  if (isSource === isDestination) return null;
  return {
    id: row.id,
    date: row.date,
    description: row.description,
    signedAmount: isDestination || row.type === 'income' ? row.amount : -row.amount,
  };
}

export function matchesStatementEntry(entry: StatementEntry, posting: Posting): boolean {
  const daysApart = Math.abs(Date.parse(entry.date) - Date.parse(posting.date)) / 86_400_000;
  return entry.signedAmount === posting.signedAmount && daysApart <= 3;
}

export function isCurrentMatch(entry: StoredStatementEntry, postings: ReadonlyMap<number, Posting>) {
  if (!entry.match) return false;
  const current = postings.get(entry.match.id);
  return Boolean(current &&
    current.date === entry.match.date &&
    current.description === entry.match.description &&
    current.signedAmount === entry.match.signedAmount);
}

export function summarizeStatement(
  balances: StatementBalances,
  rows: StoredStatementEntry[],
  postings: ReadonlyMap<number, Posting>,
  creditCard: boolean,
) {
  let clearedBalance = BigInt(balances.openingBalance);
  let unmatched = 0;
  let changed = 0;
  for (const row of rows) {
    if (isCurrentMatch(row, postings)) {
      clearedBalance += BigInt(row.signedAmount) * (creditCard ? -1n : 1n);
    } else {
      unmatched += 1;
      if (row.match) changed += 1;
    }
  }
  const difference = BigInt(balances.closingBalance) - clearedBalance;
  const toSafeNumber = (amount: bigint) => Number.isSafeInteger(Number(amount)) ? Number(amount) : null;
  return {
    clearedBalance: toSafeNumber(clearedBalance),
    difference: toSafeNumber(difference),
    unmatched,
    changed,
  };
}

export function mergeStatementEntries(
  existing: StoredStatementEntry[],
  incoming: StatementEntry[],
  makeKey: () => string,
): StoredStatementEntry[] {
  const entryKey = (entry: StatementEntry) =>
    JSON.stringify([entry.date, entry.signedAmount, entry.description.trim().toLowerCase().replace(/\s+/g, ' ')]);
  const remaining = new Map<string, number>();
  for (const entry of existing) {
    const key = entryKey(entry);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  const additions: StoredStatementEntry[] = [];
  for (const entry of incoming) {
    const key = entryKey(entry);
    const duplicates = remaining.get(key) ?? 0;
    if (duplicates > 0) remaining.set(key, duplicates - 1);
    else additions.push({ ...entry, key: makeKey(), match: null });
  }
  return [...existing, ...additions];
}
