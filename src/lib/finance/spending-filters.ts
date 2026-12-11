import { z } from 'zod';

const referenceId = z.string().regex(/^[1-9]\d{0,9}$/).refine((id) => Number(id) <= 2147483647);
export const spendingFilterSchema = z.object({
  search: z.string().trim().max(512),
  type: z.enum(['all', 'expense', 'income', 'transfer']),
  categoryId: z.union([z.literal('all'), z.literal('uncategorized'), referenceId]),
  accountId: z.union([z.literal('all'), referenceId]),
  receiptFilter: z.enum(['all', 'has_receipt', 'missing_tax_receipt']),
  matchFilters: z.boolean(),
}).strict();

export const spendingFilterNameSchema = z.string().trim().min(1).max(80);
export type SpendingFilters = z.infer<typeof spendingFilterSchema>;

export function missingSpendingFilterReferences(
  filters: SpendingFilters,
  categoryIds: ReadonlySet<string>,
  accountIds: ReadonlySet<string>
): Array<'category' | 'account'> {
  const missing: Array<'category' | 'account'> = [];
  if (filters.categoryId !== 'all' && filters.categoryId !== 'uncategorized' && !categoryIds.has(filters.categoryId)) {
    missing.push('category');
  }
  if (filters.accountId !== 'all' && !accountIds.has(filters.accountId)) {
    missing.push('account');
  }
  return missing;
}
