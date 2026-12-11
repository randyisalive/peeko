import { expect, it } from 'vitest';
import { refundAmounts } from '../refund-math';
import { isRefund, summarizeDailySpending } from '../daily-spending';

it('reserves trashed partial refunds but excludes them from net paid', () => {
  expect(refundAmounts(1000, [{ amount: 100, deletedAt: null }, { amount: 200, deletedAt: '2026-04-12' }]))
    .toEqual({ original: 1000, reserved: 300, refunded: 100, netPaid: 900 });
});

it('classifies explicit links and unlinked keyword refunds on their own dates', () => {
  const txn = { id: 2, date: '2026-04-17', type: 'income' as const, amount: 300, description: 'Merchant', categoryId: null, categoryName: '' };
  expect(isRefund(txn)).toBe(false);
  expect(isRefund({ ...txn, description: 'Merchant refund' })).toBe(true);
  const linked = { ...txn, refundOfTransactionId: 1 };
  expect(summarizeDailySpending([linked], txn.date).refundTotals).toEqual([{ currency: 'USD', amount: 300 }]);
  expect(summarizeDailySpending([linked], '2026-04-16').refundTotals).toEqual([]);
});
