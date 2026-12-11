import { expect, it } from 'vitest';
import { missingSpendingFilterReferences, spendingFilterSchema } from '../spending-filters';

const filters = {
  search: ' client ',
  type: 'expense',
  categoryId: '12',
  accountId: '21',
  receiptFilter: 'missing_tax_receipt',
  matchFilters: true,
};

it('stores a filter set without a date or month', () => {
  expect(spendingFilterSchema.parse(filters)).toEqual({ ...filters, search: 'client' });
  expect(spendingFilterSchema.safeParse({ ...filters, month: '2026-04' }).success).toBe(false);
  expect(spendingFilterSchema.safeParse({ ...filters, accountId: '12x' }).success).toBe(false);
});

it('flags missing references without falling back to all transactions', () => {
  const parsed = spendingFilterSchema.parse(filters);
  expect(missingSpendingFilterReferences(parsed, new Set(), new Set())).toEqual(['category', 'account']);
  expect(missingSpendingFilterReferences(parsed, new Set(['12']), new Set(['21']))).toEqual([]);
  expect(missingSpendingFilterReferences({ ...parsed, categoryId: 'uncategorized', accountId: 'all' }, new Set(), new Set())).toEqual([]);
});
