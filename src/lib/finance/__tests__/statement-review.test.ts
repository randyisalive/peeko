import { describe, expect, it } from 'vitest';
import { accountPosting, matchesStatementEntry, mergeStatementEntries, summarizeStatement } from '../statement-review';
import { parseReviewBankFile, parseReviewCsv, parseReviewCsvRows } from '../review-import';

const payment = { id: 1, description: 'Groceries', date: '2026-11-10', accountId: 1, toAccountId: null, amount: 2250, type: 'expense' };
const entry = { date: payment.date, description: payment.description, signedAmount: -payment.amount };

describe('statement review', () => {
  it('uses the parent total for a split transaction and each account’s own side of a transfer', () => {
    const split = { ...payment, splits: [{ amount: 1000 }, { amount: 1250 }] };
    expect(accountPosting(split, 1)?.signedAmount).toBe(-2250);
    const transfer = { ...payment, type: 'transfer', toAccountId: 2 };
    expect(accountPosting(transfer, 1)?.signedAmount).toBe(-2250);
    expect(accountPosting(transfer, 2)?.signedAmount).toBe(2250);
    expect(accountPosting(transfer, 3)).toBeNull();
    expect(accountPosting({ ...transfer, toAccountId: 1 }, 1)).toBeNull();
  });

  it('matches by sign and date without counting unmatched, changed, or deleted transactions', () => {
    const posting = accountPosting(payment, 1)!;
    expect(matchesStatementEntry({ ...entry, date: '2026-11-13' }, posting)).toBe(true);
    expect(matchesStatementEntry({ ...entry, date: '2026-11-14' }, posting)).toBe(false);
    expect(matchesStatementEntry({ ...entry, signedAmount: 2250 }, posting)).toBe(false);
    const balances = { startDate: '2026-11-01', endDate: '2026-11-30', openingBalance: 10000, closingBalance: 7750 };
    const rows = [{ ...entry, key: 'expense', match: posting }];
    expect(summarizeStatement(balances, rows, new Map([[1, posting]]), false)).toEqual({ clearedBalance: 7750, difference: 0, unmatched: 0, changed: 0 });
    expect(summarizeStatement(balances, rows, new Map([[1, { ...posting, date: '2026-11-11' }]]), false)).toEqual({ clearedBalance: 10000, difference: -2250, unmatched: 1, changed: 1 });
    expect(summarizeStatement(balances, rows, new Map(), false)).toEqual({ clearedBalance: 10000, difference: -2250, unmatched: 1, changed: 1 });
  });

  it('decreases a credit card balance owed when a refund posts', () => {
    const posting = accountPosting({ ...payment, type: 'income' }, 1)!;
    const balances = { startDate: '2026-11-01', endDate: '2026-11-30', openingBalance: 4500, closingBalance: 2250 };
    const rows = [{ ...entry, signedAmount: 2250, key: 'refund', match: posting }];
    expect(summarizeStatement(balances, rows, new Map([[1, posting]]), true).difference).toBe(0);
  });

  it('keeps duplicate occurrences from one file and preserves their matches on reimport', () => {
    const existing = [{ ...entry, key: 'first', match: accountPosting(payment, 1) }];
    const merged = mergeStatementEntries(existing, [entry, { ...entry, description: ' groceries ' }], () => 'second');
    expect(merged.map(({ key, match }) => [key, match?.id ?? null])).toEqual([['first', 1], ['second', null]]);
    expect(mergeStatementEntries(merged, [entry, entry], () => 'duplicate')).toEqual(merged);
  });

  it('parses local CSV formatting, signed OFX refunds and card payments, and QIF transfers', () => {
    const { rows } = parseReviewCsv('Tanggal;Keterangan;Nominal\n30/11/2026;Belanja;-123.456,78');
    expect(parseReviewCsvRows(rows, { date: 0, description: 1, amount: 2 }, true, true))
      .toEqual([{ date: '2026-11-30', description: 'Belanja', signedAmount: -12345678 }]);
    expect(parseReviewBankFile('<STMTTRN><TRNTYPE>PAYMENT\n<DTPOSTED>20261130\n<TRNAMT>22.50\n<NAME>Payment\n</STMTTRN>', 'bank.ofx')[0]?.signedAmount).toBe(2250);
    expect(parseReviewBankFile("!Type:Bank\nD11/30'26\nT-22.50\nPCard Payment\n^", 'bank.qif')[0]?.signedAmount).toBe(-2250);
    expect(() => parseReviewBankFile('<STMTTRN><TRNAMT>20\n</STMTTRN>', 'bank.ofx')).toThrow('posting date');
  });
});
