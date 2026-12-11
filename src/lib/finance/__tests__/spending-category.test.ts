import { expect, it } from 'vitest';
import { spendingCategoryParts } from '../spending-category';

it('uses matching split portions and supports uncategorized portions', () => {
  const parent = { categoryId: 1, amount: 1200 };
  const splits = [{ categoryId: 2, amount: 900 }, { categoryId: null, amount: 300 }];
  expect(spendingCategoryParts(parent, splits, '1')).toEqual([]);
  expect(spendingCategoryParts(parent, splits, '2')).toEqual([splits[0]]);
  expect(spendingCategoryParts(parent, splits, 'uncategorized')).toEqual([splits[1]]);
  expect(spendingCategoryParts(parent, [], '1')).toEqual([parent]);
});
